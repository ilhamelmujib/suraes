import java.util.HashMap;

public class Bench {
    static final class Node {
        final Node l, r;
        Node(Node l, Node r) { this.l = l; this.r = r; }
    }

    static int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }

    static long mandel(int N, int M) {
        long total = 0;
        for (int y = 0; y < N; y++) {
            double ci = 2.0 * y / N - 1.0;
            for (int x = 0; x < N; x++) {
                double cr = 2.0 * x / N - 1.5;
                double zr = 0, zi = 0;
                int i = 0;
                while (i < M && zr * zr + zi * zi <= 4.0) {
                    double t = zr * zr - zi * zi + cr;
                    zi = 2.0 * zr * zi + ci;
                    zr = t;
                    i++;
                }
                total += i;
            }
        }
        return total;
    }

    static String hashmap(int N) {
        HashMap<Integer, Integer> m = new HashMap<>();
        for (int i = 0; i < N; i++) m.put((i * 31) % 1000003, i);
        long s = 0;
        for (int i = 0; i < N; i++) {
            Integer v = m.get((i * 17) % 1000003);
            if (v != null) s += v;
        }
        return m.size() + " " + s;
    }

    static Node make(int d) { return d == 0 ? new Node(null, null) : new Node(make(d - 1), make(d - 1)); }
    static int check(Node n) { return n.l == null ? 1 : 1 + check(n.l) + check(n.r); }
    static long trees(int D, int I) {
        long t = 0;
        for (int k = 0; k < I; k++) t += check(make(D));
        return t;
    }

    public static void main(String[] a) {
        String r = switch (a[0]) {
            case "noop" -> "0";
            case "fib" -> String.valueOf(fib(38));
            case "mandel" -> String.valueOf(mandel(1000, 100));
            case "hashmap" -> hashmap(1000000);
            case "trees" -> String.valueOf(trees(18, 20));
            default -> throw new IllegalArgumentException(a[0]);
        };
        System.out.println(r);
    }
}
