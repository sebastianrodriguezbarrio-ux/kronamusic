package com.kronamusic.app;

/** Stateful stereo DSP, run on the plugin worker, not the UI or microphone thread.
 * Float PCM preserves headroom. The input take is never changed. */
public final class KronaTrackFx {
    public static final class Settings {
        public double gate, saturation, phone, deess, low, mid, high, comp, limit;
        public double delayTime = .25, delayFeedback = .25, delayMix;
    }
    private final Settings fx;
    private final Filter[][] filters = new Filter[2][6];
    private final float[][] echo;
    private int cursor;
    private double envelope, gateGain = 1, compression = 1, limiting = 1;
    private final double gateDecay, gateOpen, gateClose, attack, release, limitAttack, limitRelease;
    private final double threshold, ratio, makeup, ceiling, gateThreshold;

    public KronaTrackFx(int rate, Settings s) {
        if (rate < 8000 || rate > 192000) throw new IllegalArgumentException("Frecuencia de audio inválida.");
        fx = s;
        s.gate = amount(s.gate); s.saturation = amount(s.saturation); s.phone = amount(s.phone);
        s.deess = amount(s.deess); s.comp = amount(s.comp); s.limit = amount(s.limit); s.delayMix = amount(s.delayMix);
        s.delayFeedback = clamp(s.delayFeedback, 0, .85); s.delayTime = clamp(s.delayTime, .001, 2);
        s.low = clamp(s.low, -24, 24); s.mid = clamp(s.mid, -24, 24); s.high = clamp(s.high, -24, 24);
        for (int c = 0; c < 2; c++) {
            filters[c][0] = new Filter("highpass", 350, .707, 0, rate);
            filters[c][1] = new Filter("lowpass", 3200, .707, 0, rate);
            filters[c][2] = new Filter("peak", 6500, 2, -12 * s.deess, rate);
            filters[c][3] = new Filter("low", 200, .707, s.low, rate);
            filters[c][4] = new Filter("peak", 1000, 1, s.mid, rate);
            filters[c][5] = new Filter("high", 4000, .707, s.high, rate);
        }
        echo = s.delayMix > 0 ? new float[2][Math.max(1, (int)Math.round(s.delayTime * rate))] : null;
        gateDecay = Math.exp(-1.0 / (rate * .06)); gateOpen = smooth(rate, .003); gateClose = 1 - gateDecay;
        attack = smooth(rate, .005); release = smooth(rate, .15);
        limitAttack = smooth(rate, .001); limitRelease = smooth(rate, .05);
        threshold = Math.pow(10, -30 * s.comp / 20); ratio = 1 + 7 * s.comp;
        makeup = Math.pow(10, 6 * s.comp / 20);
        ceiling = Math.pow(10, (-1.5 - 10.5 * s.limit) / 20);
        gateThreshold = s.gate > 0 ? Math.pow(10, (-65 + 40 * s.gate) / 20) : 0;
    }
    private static double smooth(int rate, double seconds) { return 1 - Math.exp(-1.0 / (rate * seconds)); }
    private static double amount(double n) { return clamp(n, 0, 1); }
    private static double clamp(double n, double min, double max) { return Double.isFinite(n) ? Math.max(min, Math.min(max, n)) : min; }
    private double serial(double x, int c) {
        if (fx.saturation > 0) x = x * (1 - fx.saturation) + Math.tanh(3 * x) / Math.tanh(3) * fx.saturation;
        if (fx.phone > 0) x = x * (1 - fx.phone) + filters[c][1].run(filters[c][0].run(x)) * fx.phone;
        if (fx.deess > 0) x = filters[c][2].run(x);
        if (fx.low != 0) x = filters[c][3].run(x);
        if (fx.mid != 0) x = filters[c][4].run(x);
        if (fx.high != 0) x = filters[c][5].run(x);
        return x;
    }
    /** In-place interleaved stereo; filters, envelopes and echoes survive every bridge chunk. */
    public void process(float[] samples) {
        if (samples.length % 2 != 0) throw new IllegalArgumentException("Falta un canal de audio.");
        for (int i = 0; i < samples.length; i += 2) {
            double l = Float.isFinite(samples[i]) ? samples[i] : 0;
            double r = Float.isFinite(samples[i + 1]) ? samples[i + 1] : 0;
            envelope = Math.max(Math.max(Math.abs(l), Math.abs(r)), envelope * gateDecay);
            double target = gateThreshold == 0 || envelope >= gateThreshold ? 1 : 0;
            gateGain += (target - gateGain) * (target > 0 ? gateOpen : gateClose);
            l = serial(l * gateGain, 0); r = serial(r * gateGain, 1);
            double peak = Math.max(Math.abs(l), Math.abs(r));
            double cg = fx.comp > 0 && peak > threshold ? Math.pow(peak / threshold, 1 / ratio - 1) : 1;
            compression += (cg - compression) * (cg < compression ? attack : release);
            l *= compression * makeup; r *= compression * makeup;
            peak = Math.max(Math.abs(l), Math.abs(r));
            double lg = peak > ceiling ? Math.pow(peak / ceiling, 1.0 / 20 - 1) : 1;
            limiting += (lg - limiting) * (lg < limiting ? limitAttack : limitRelease);
            // Safety catches transients faster than the envelope without integer clipping.
            l = clamp(l * limiting, -ceiling, ceiling); r = clamp(r * limiting, -ceiling, ceiling);
            if (echo != null) {
                double dl = echo[0][cursor], dr = echo[1][cursor];
                echo[0][cursor] = (float)(l + dl * fx.delayFeedback);
                echo[1][cursor] = (float)(r + dr * fx.delayFeedback);
                l += dl * fx.delayMix; r += dr * fx.delayMix;
                cursor = (cursor + 1) % echo[0].length;
            }
            samples[i] = (float)l; samples[i + 1] = (float)r;
        }
    }
    /** RBJ biquads: same frequencies/Q as the web track rack. */
    private static final class Filter {
        final double b0, b1, b2, a1, a2;
        double z1, z2;
        Filter(String kind, double hz, double q, double db, int rate) {
            double w = 2 * Math.PI * Math.min(hz, rate * .45) / rate, cos = Math.cos(w), sin = Math.sin(w);
            double A = Math.pow(10, db / 40), alpha = sin / (2 * q), beta = 2 * Math.sqrt(A) * alpha;
            double B0, B1, B2, A0, A1, A2;
            if (kind.equals("peak")) {
                B0 = 1 + alpha * A; B1 = -2 * cos; B2 = 1 - alpha * A;
                A0 = 1 + alpha / A; A1 = -2 * cos; A2 = 1 - alpha / A;
            } else if (kind.equals("low")) {
                B0 = A * ((A+1)-(A-1)*cos+beta); B1 = 2*A*((A-1)-(A+1)*cos); B2 = A*((A+1)-(A-1)*cos-beta);
                A0 = (A+1)+(A-1)*cos+beta; A1 = -2*((A-1)+(A+1)*cos); A2 = (A+1)+(A-1)*cos-beta;
            } else if (kind.equals("high")) {
                B0 = A*((A+1)+(A-1)*cos+beta); B1 = -2*A*((A-1)+(A+1)*cos); B2 = A*((A+1)+(A-1)*cos-beta);
                A0 = (A+1)-(A-1)*cos+beta; A1 = 2*((A-1)-(A+1)*cos); A2 = (A+1)-(A-1)*cos-beta;
            } else {
                boolean hp = kind.equals("highpass");
                B0 = (1 + (hp ? cos : -cos))/2; B1 = hp ? -(1+cos) : 1-cos; B2 = B0;
                A0 = 1+alpha; A1 = -2*cos; A2 = 1-alpha;
            }
            b0=B0/A0; b1=B1/A0; b2=B2/A0; a1=A1/A0; a2=A2/A0;
        }
        double run(double x) { double y = b0*x+z1; z1=b1*x-a1*y+z2; z2=b2*x-a2*y; return y; }
    }
}
