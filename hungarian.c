/*
 * Hungarian minimum-cost rectangular assignment, WebAssembly32 ABI v1.
 *
 * Input:  matrix_ptr -> Float64[rows*cols], row-major, 1..512 per dimension.
 * Output: assignment_ptr -> Int32[rows] (-1 = unmatched),
 *         objective_ptr -> Float64[1], iterations_ptr -> Uint32[1].
 * Status: 0 OPTIMAL, 1 TIMEOUT, 2 NUMERICAL_INSTABILITY,
 *         3 INVALID_INPUT, 4 OUT_OF_MEMORY.
 *
 * One instance handles one synchronous call at a time (static scratch memory).
 * No JavaScript solver callbacks. env.now_ms only provides a monotonic clock.
 */
#include <stdint.h>
#include <stddef.h>

#define MAX_DIMENSION 512u
#define MEMORY_LIMIT_BYTES 67108864u
#define PAGE_BYTES 65536u
#define HEADER_MAGIC 0x48554e47u
#define UINT32_MAX_VALUE 0xffffffffu

extern unsigned char __heap_base;
__attribute__((import_module("env"), import_name("now_ms")))
extern double now_ms(void);

/* Simple first-fit recycling allocator. Each block is 8-byte aligned. */
typedef struct {
    uint32_t capacity;
    uint32_t next;
    uint32_t magic;
    uint32_t in_use;
} Block;

static uint32_t heap_top = 0;
static uint32_t free_head = 0;

static uint64_t current_memory_bytes(void) {
    return (uint64_t)__builtin_wasm_memory_size(0) * PAGE_BYTES;
}

static uint32_t align8(uint32_t value) {
    return (value + 7u) & ~7u;
}

__attribute__((export_name("wasm_alloc")))
uint32_t wasm_alloc(uint32_t bytes) {
    if (bytes == 0u || bytes > MEMORY_LIMIT_BYTES - 32u) return 0u;
    uint32_t requested = align8(bytes);
    if (requested < bytes) return 0u;
    uint32_t previous = 0u;
    uint32_t current = free_head;
    while (current != 0u) {
        Block *block = (Block *)(uintptr_t)current;
        if (block->magic != HEADER_MAGIC || block->in_use != 0u) return 0u;
        if (block->capacity >= requested) {
            if (previous != 0u) ((Block *)(uintptr_t)previous)->next = block->next;
            else free_head = block->next;
            block->next = 0u;
            block->in_use = 1u;
            return current + (uint32_t)sizeof(Block);
        }
        previous = current;
        current = block->next;
    }
    if (heap_top == 0u) {
        uint32_t base = (uint32_t)(uintptr_t)&__heap_base;
        if (base > MEMORY_LIMIT_BYTES - 8u) return 0u;
        heap_top = align8(base);
    }
    uint64_t needed = (uint64_t)heap_top + sizeof(Block) + requested;
    if (needed > MEMORY_LIMIT_BYTES) return 0u;
    uint64_t old_bytes = current_memory_bytes();
    if (needed > old_bytes) {
        uint64_t delta = needed - old_bytes;
        uint32_t grow_pages = (uint32_t)((delta + PAGE_BYTES - 1u) / PAGE_BYTES);
        if (__builtin_wasm_memory_grow(0, grow_pages) == (size_t)-1) return 0u;
    }
    uint32_t header = heap_top;
    heap_top = (uint32_t)needed;
    Block *block = (Block *)(uintptr_t)header;
    block->capacity = requested;
    block->next = 0u;
    block->magic = HEADER_MAGIC;
    block->in_use = 1u;
    return header + (uint32_t)sizeof(Block);
}

__attribute__((export_name("wasm_free")))
void wasm_free(uint32_t ptr) {
    if (ptr == 0u || ptr < sizeof(Block) || (ptr & 7u) != 0u) return;
    uint32_t header = ptr - (uint32_t)sizeof(Block);
    if ((uint64_t)header + sizeof(Block) > current_memory_bytes()) return;
    Block *block = (Block *)(uintptr_t)header;
    if (block->magic != HEADER_MAGIC || block->in_use != 1u) return;
    block->in_use = 0u;
    block->next = free_head;
    free_head = header;
}

static double row_potential[MAX_DIMENSION + 1u];
static double col_potential[MAX_DIMENSION + 1u];
static double minimum_reduced[MAX_DIMENSION + 1u];
static int32_t p[MAX_DIMENSION + 1u];
static int32_t way[MAX_DIMENSION + 1u];
static uint8_t used[MAX_DIMENSION + 1u];

static int finite_double(double x) {
    return x == x && x <= __DBL_MAX__ && x >= -__DBL_MAX__;
}

static int region_valid(uint32_t ptr, uint64_t bytes, uint32_t alignment) {
    return ptr != 0u && (ptr & (alignment - 1u)) == 0u &&
           (uint64_t)ptr + bytes <= current_memory_bytes();
}

static double matrix_cost(const double *matrix, uint32_t cols,
                          uint32_t i, uint32_t j, int transpose) {
    /* i/j are internal 0-based indices. Transpose is a view, not a copy. */
    return transpose ? matrix[(uint64_t)j * cols + i] :
                       matrix[(uint64_t)i * cols + j];
}

__attribute__((export_name("hungarian_solve")))
int32_t hungarian_solve(uint32_t matrix_ptr, uint32_t rows, uint32_t cols,
                        uint32_t assignment_ptr, uint32_t objective_ptr,
                        uint32_t iterations_ptr, uint32_t max_iterations,
                        double deadline_ms) {
    if (rows == 0u || cols == 0u || rows > MAX_DIMENSION || cols > MAX_DIMENSION ||
        deadline_ms != deadline_ms || deadline_ms < 0.0) return 3;
    if (!region_valid(matrix_ptr, (uint64_t)rows * cols * sizeof(double), 8u) ||
        !region_valid(assignment_ptr, (uint64_t)rows * sizeof(int32_t), 4u) ||
        !region_valid(objective_ptr, sizeof(double), 8u) ||
        !region_valid(iterations_ptr, sizeof(uint32_t), 4u)) return 3;
    const double *matrix = (const double *)(uintptr_t)matrix_ptr;
    int32_t *assignment = (int32_t *)(uintptr_t)assignment_ptr;
    double *objective = (double *)(uintptr_t)objective_ptr;
    uint32_t *iterations = (uint32_t *)(uintptr_t)iterations_ptr;
    for (uint32_t i = 0u; i < rows * cols; ++i) {
        if (!finite_double(matrix[i])) return 3;
    }
    for (uint32_t i = 0u; i < rows; ++i) assignment[i] = -1;
    *iterations = 0u;
    *objective = 0.0;
    int transpose = rows > cols;
    uint32_t n = transpose ? cols : rows;
    uint32_t m = transpose ? rows : cols;
    for (uint32_t i = 0u; i <= n; ++i) row_potential[i] = 0.0;
    for (uint32_t j = 0u; j <= m; ++j) {
        col_potential[j] = 0.0;
        p[j] = 0;
        way[j] = 0;
    }
    const double inf = __builtin_huge_val();
    for (uint32_t i = 1u; i <= n; ++i) {
        p[0] = (int32_t)i;
        uint32_t j0 = 0u;
        for (uint32_t j = 0u; j <= m; ++j) {
            minimum_reduced[j] = inf;
            used[j] = 0u;
        }
        do {
            if (*iterations >= max_iterations || now_ms() >= deadline_ms) return 1;
            ++(*iterations);
            used[j0] = 1u;
            uint32_t i0 = (uint32_t)p[j0];
            double delta = inf;
            uint32_t j1 = 0u;
            for (uint32_t j = 1u; j <= m; ++j) {
                if (used[j]) continue;
                double difference = matrix_cost(matrix, cols, i0 - 1u, j - 1u, transpose)
                                    - row_potential[i0];
                if (!finite_double(difference)) return 2;
                double cur = difference - col_potential[j];
                if (!finite_double(cur)) return 2;
                if (cur < minimum_reduced[j]) {
                    minimum_reduced[j] = cur;
                    way[j] = (int32_t)j0;
                }
                if (minimum_reduced[j] < delta) {
                    delta = minimum_reduced[j];
                    j1 = j;
                }
            }
            if (j1 == 0u || !finite_double(delta)) return 2;
            /* Validate ALL updates before writing any, preserving numeric safety. */
            for (uint32_t j = 0u; j <= m; ++j) {
                if (used[j]) {
                    if (!finite_double(row_potential[(uint32_t)p[j]] + delta) ||
                        !finite_double(col_potential[j] - delta)) return 2;
                } else if (minimum_reduced[j] != inf &&
                           !finite_double(minimum_reduced[j] - delta)) return 2;
            }
            for (uint32_t j = 0u; j <= m; ++j) {
                if (used[j]) {
                    row_potential[(uint32_t)p[j]] += delta;
                    col_potential[j] -= delta;
                } else if (minimum_reduced[j] != inf) {
                    minimum_reduced[j] -= delta;
                }
            }
            j0 = j1;
        } while (p[j0] != 0);
        do {
            uint32_t j1 = (uint32_t)way[j0];
            p[j0] = p[j1];
            j0 = j1;
        } while (j0 != 0u);
    }
    for (uint32_t j = 1u; j <= m; ++j) {
        if (p[j] == 0) continue;
        if (transpose) assignment[j - 1u] = p[j] - 1;
        else assignment[(uint32_t)p[j] - 1u] = (int32_t)j - 1;
    }
    double total = 0.0;
    for (uint32_t i = 0u; i < rows; ++i) {
        if (assignment[i] != -1) {
            total += matrix[(uint64_t)i * cols + (uint32_t)assignment[i]];
            if (!finite_double(total)) return 2;
        }
    }
    *objective = total;
    return 0;
}
