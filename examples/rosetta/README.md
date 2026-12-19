# Rosetta Code tasks in suraes

Solutions to well-known [Rosetta Code](https://rosettacode.org) tasks, one program per
task. Each one is tested like every other example: its `.expect` file holds its output,
and the test suite builds and runs it, with the leak check, before every commit.

```sh
suraes run examples/rosetta/n-queens.sur
```

| Task | Program |
|---|---|
| [99 bottles of beer](https://rosettacode.org/wiki/99_bottles_of_beer) | [`99-bottles-of-beer.sur`](99-bottles-of-beer.sur) |
| [Ackermann function](https://rosettacode.org/wiki/Ackermann_function) | [`ackermann-function.sur`](ackermann-function.sur) |
| [Binary search](https://rosettacode.org/wiki/Binary_search) | [`binary-search.sur`](binary-search.sur) |
| [Closures/Value capture](https://rosettacode.org/wiki/Closures/Value_capture) | [`closures-value-capture.sur`](closures-value-capture.sur) |
| [Concurrent computing](https://rosettacode.org/wiki/Concurrent_computing) | [`concurrent-computing.sur`](concurrent-computing.sur) |
| [Dot product](https://rosettacode.org/wiki/Dot_product) | [`dot-product.sur`](dot-product.sur) |
| [Factorial](https://rosettacode.org/wiki/Factorial) | [`factorial.sur`](factorial.sur) |
| [Fibonacci sequence](https://rosettacode.org/wiki/Fibonacci_sequence) | [`fibonacci-sequence.sur`](fibonacci-sequence.sur) |
| [FizzBuzz](https://rosettacode.org/wiki/FizzBuzz) | [`fizzbuzz.sur`](fizzbuzz.sur) |
| [Greatest common divisor](https://rosettacode.org/wiki/Greatest_common_divisor) | [`greatest-common-divisor.sur`](greatest-common-divisor.sur) |
| [Hello world/Text](https://rosettacode.org/wiki/Hello_world/Text) | [`hello-world.sur`](hello-world.sur) |
| [Higher-order functions](https://rosettacode.org/wiki/Higher-order_functions) | [`higher-order-functions.sur`](higher-order-functions.sur) |
| [Mandelbrot set](https://rosettacode.org/wiki/Mandelbrot_set) | [`mandelbrot-set.sur`](mandelbrot-set.sur) |
| [Matrix multiplication](https://rosettacode.org/wiki/Matrix_multiplication) | [`matrix-multiplication.sur`](matrix-multiplication.sur) |
| [N-queens problem](https://rosettacode.org/wiki/N-queens_problem) | [`n-queens.sur`](n-queens.sur) |
| [Palindrome detection](https://rosettacode.org/wiki/Palindrome_detection) | [`palindrome-detection.sur`](palindrome-detection.sur) |
| [Sorting algorithms/Quicksort](https://rosettacode.org/wiki/Sorting_algorithms/Quicksort) | [`quicksort.sur`](quicksort.sur) |
| [Reverse a string](https://rosettacode.org/wiki/Reverse_a_string) | [`reverse-a-string.sur`](reverse-a-string.sur) |
| [Sieve of Eratosthenes](https://rosettacode.org/wiki/Sieve_of_Eratosthenes) | [`sieve-of-eratosthenes.sur`](sieve-of-eratosthenes.sur) |
| [Towers of Hanoi](https://rosettacode.org/wiki/Towers_of_Hanoi) | [`towers-of-hanoi.sur`](towers-of-hanoi.sur) |

## Adding a solution to Rosetta Code

Rosetta Code lists a language once it has a page, `Category:Suraes`, made with the
`{{language}}` template. A solution goes under the task, in a `{{header|Suraes}}`
section, with the program in `<syntaxhighlight lang="text">` (Rosetta Code's highlighter
does not know suraes yet) and, if the task asks for it, the output after `{{out}}`.
Keep the program as it is here, so that it stays tested.
