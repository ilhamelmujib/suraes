import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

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

    static final class Body {
        double x, y, z, vx, vy, vz, m;
        Body(double x, double y, double z, double vx, double vy, double vz, double m) {
            this.x = x; this.y = y; this.z = z; this.vx = vx; this.vy = vy; this.vz = vz; this.m = m;
        }
    }

    static final double SOLAR_MASS = 4 * Math.PI * Math.PI;
    static final double DAYS = 365.24;

    static double energy(Body[] b) {
        double e = 0;
        for (int i = 0; i < b.length; i++) {
            e += 0.5 * b[i].m * (b[i].vx * b[i].vx + b[i].vy * b[i].vy + b[i].vz * b[i].vz);
            for (int j = i + 1; j < b.length; j++) {
                double dx = b[i].x - b[j].x, dy = b[i].y - b[j].y, dz = b[i].z - b[j].z;
                e -= b[i].m * b[j].m / Math.sqrt(dx * dx + dy * dy + dz * dz);
            }
        }
        return e;
    }

    static String nbody(int steps) {
        Body[] b = {
            new Body(0, 0, 0, 0, 0, 0, SOLAR_MASS),
            new Body(4.84143144246472090e+00, -1.16032004402742839e+00, -1.03622044471123109e-01,
                1.66007664274403694e-03 * DAYS, 7.69901118419740425e-03 * DAYS, -6.90460016972063023e-05 * DAYS,
                9.54791938424326609e-04 * SOLAR_MASS),
            new Body(8.34336671824457987e+00, 4.12479856412430479e+00, -4.03523417114321381e-01,
                -2.76742510726862411e-03 * DAYS, 4.99852801234917238e-03 * DAYS, 2.30417297573763929e-05 * DAYS,
                2.85885980666130812e-04 * SOLAR_MASS),
            new Body(1.28943695621391310e+01, -1.51111514016986312e+01, -2.23307578892655734e-01,
                2.96460137564761618e-03 * DAYS, 2.37847173959480950e-03 * DAYS, -2.96589568540237556e-05 * DAYS,
                4.36624404335156298e-05 * SOLAR_MASS),
            new Body(1.53796971148509165e+01, -2.59193146099879641e+01, 1.79258772950371181e-01,
                2.68067772490389322e-03 * DAYS, 1.62824170038242295e-03 * DAYS, -9.51592254519715870e-05 * DAYS,
                5.15138902046611451e-05 * SOLAR_MASS),
        };
        double px = 0, py = 0, pz = 0;
        for (Body p : b) { px += p.vx * p.m; py += p.vy * p.m; pz += p.vz * p.m; }
        b[0].vx = -px / SOLAR_MASS; b[0].vy = -py / SOLAR_MASS; b[0].vz = -pz / SOLAR_MASS;
        double e0 = energy(b);
        int n = b.length;
        for (int s = 0; s < steps; s++) {
            for (int i = 0; i < n; i++) {
                Body bi = b[i];
                for (int j = i + 1; j < n; j++) {
                    Body bj = b[j];
                    double dx = bi.x - bj.x, dy = bi.y - bj.y, dz = bi.z - bj.z;
                    double d2 = dx * dx + dy * dy + dz * dz;
                    double mag = 0.01 / (d2 * Math.sqrt(d2));
                    bi.vx -= dx * bj.m * mag; bi.vy -= dy * bj.m * mag; bi.vz -= dz * bj.m * mag;
                    bj.vx += dx * bi.m * mag; bj.vy += dy * bi.m * mag; bj.vz += dz * bi.m * mag;
                }
            }
            for (Body p : b) { p.x += 0.01 * p.vx; p.y += 0.01 * p.vy; p.z += 0.01 * p.vz; }
        }
        return String.format(Locale.ROOT, "%.9f %.9f", e0, energy(b));
    }

    static String wordfreq(int n) {
        String[] vocab = new String[5000];
        for (int k = 0; k < 5000; k++) {
            StringBuilder w = new StringBuilder();
            for (int x = k + 1; x > 0; x /= 26) w.append((char) ('a' + x % 26));
            vocab[k] = w.toString();
        }
        StringBuilder text = new StringBuilder();
        long s = 42;
        for (int i = 0; i < n; i++) {
            s = (s * 1103515245L + 12345) % 2147483648L;
            text.append(vocab[(int) ((s >> 16) % 5000)]);
            if (i < n - 1) text.append(' ');
        }
        HashMap<String, Integer> counts = new HashMap<>();
        for (String w : text.toString().split(" ")) counts.merge(w, 1, Integer::sum);
        List<Map.Entry<String, Integer>> es = new ArrayList<>(counts.entrySet());
        es.sort((x, y) -> !x.getValue().equals(y.getValue())
            ? Integer.compare(y.getValue(), x.getValue()) : x.getKey().compareTo(y.getKey()));
        StringBuilder out = new StringBuilder();
        for (int t = 0; t < 10 && t < es.size(); t++) {
            if (t > 0) out.append(' ');
            out.append(es.get(t).getKey()).append(':').append(es.get(t).getValue());
        }
        return out.toString();
    }

    static String sortbench(int n) {
        long[] v = new long[n];
        long s = 42;
        for (int i = 0; i < n; i++) { s = (s * 1103515245L + 12345) % 2147483648L; v[i] = s; }
        Arrays.sort(v);
        return v[0] + " " + v[n / 2] + " " + v[n - 1];
    }

    static String matmul(int n) {
        double[] a = new double[n * n], b = new double[n * n], c = new double[n * n];
        for (int i = 0; i < n; i++)
            for (int j = 0; j < n; j++) {
                a[i * n + j] = (i * 7 + j * 3) % 11 - 5;
                b[i * n + j] = (i * 5 + j * 2) % 13 - 6;
            }
        for (int i = 0; i < n; i++)
            for (int k = 0; k < n; k++) {
                double aik = a[i * n + k];
                for (int j = 0; j < n; j++) c[i * n + j] += aik * b[k * n + j];
            }
        double sum = 0;
        for (double x : c) sum += x;
        return (long) sum + " " + (long) c[17 * n + 42];
    }

    public static void main(String[] a) {
        String r = switch (a[0]) {
            case "noop" -> "0";
            case "fib" -> String.valueOf(fib(38));
            case "mandel" -> String.valueOf(mandel(1000, 100));
            case "hashmap" -> hashmap(1000000);
            case "trees" -> String.valueOf(trees(18, 20));
            case "nbody" -> nbody(1000000);
            case "wordfreq" -> wordfreq(3000000);
            case "sort" -> sortbench(1000000);
            case "matmul" -> matmul(500);
            default -> throw new IllegalArgumentException(a[0]);
        };
        System.out.println(r);
    }
}
