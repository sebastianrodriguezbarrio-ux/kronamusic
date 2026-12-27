package com.kronamusic.app;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;

/**
 * Efectos vocales offline (Paso 7) para los WAV de KronaAudioEngine:
 * PCM de 16 bits, mono, cabecera de 44 bytes.
 *
 * Cadena: paso alto -> limpieza de medios graves -> presencia -> brillo (air)
 * -> de-esser suave -> compresor con empuje -> saturacion calida
 * -> (en SPACE) ambiente estereo simulado con ducking y corte de graves.
 *
 * Procesa por bloques y nunca modifica el archivo de entrada.
 */
public final class KronaVocalFx {

    public static final int CLEAN = 0;
    public static final int SPACE = 1;

    public interface ProgressCallback {
        void onProgress(int percent);
    }

    private KronaVocalFx() {}

    public static void process(
            File input,
            File output,
            int preset,
            ProgressCallback callback) throws IOException {

        if (input == null || !input.isFile()) {
            throw new IOException("No hay una voz guardada.");
        }

        if (output == null ||
                input.getCanonicalPath().equals(output.getCanonicalPath())) {
            throw new IOException("La salida debe ser una copia distinta.");
        }

        if (preset != CLEAN && preset != SPACE) {
            throw new IOException("Preset desconocido.");
        }

        File parent = output.getAbsoluteFile().getParentFile();
        if (parent == null || (!parent.isDirectory() && !parent.mkdirs())) {
            throw new IOException("No se pudo preparar la carpeta.");
        }

        File work = File.createTempFile("krona-fx-work-", ".tmp", parent);
        boolean success = false;

        try {
            render(input, output, work, preset, callback);
            success = true;
        } finally {
            work.delete();
            if (!success && output.exists()) {
                output.delete();
            }
        }
    }

    private static void render(
            File input,
            File output,
            File work,
            int preset,
            ProgressCallback callback) throws IOException {

        try (
            RandomAccessFile source = new RandomAccessFile(input, "r");
            RandomAccessFile intermediate = new RandomAccessFile(work, "rw")
        ) {
            byte[] header = new byte[44];
            source.readFully(header);

            if (!tag(header, 0, "RIFF") ||
                    !tag(header, 8, "WAVE") ||
                    !tag(header, 12, "fmt ") ||
                    !tag(header, 36, "data") ||
                    uint32(header, 16) != 16 ||
                    uint16(header, 20) != 1 ||
                    uint16(header, 22) != 1 ||
                    uint32(header, 34) != 16) {
                throw new IOException(
                    "Usa una voz WAV mono de 16 bits grabada en este laboratorio."
                );
            }

            long sampleRateLong = uint32(header, 24);
            if (sampleRateLong < 8000 || sampleRateLong > 96000) {
                throw new IOException("Frecuencia WAV no compatible.");
            }

            int sampleRate = (int) sampleRateLong;
            if (uint16(header, 32) != 2 ||
                    uint32(header, 28) != sampleRate * 2L) {
                throw new IOException("La cabecera WAV no es valida.");
            }

            long dataBytes = uint32(header, 40);
            if (dataBytes < 2 ||
                    (dataBytes & 1L) != 0 ||
                    dataBytes > source.length() - 44L) {
                throw new IOException("La grabacion esta vacia o incompleta.");
            }

            long inputSamples = dataBytes / 2L;
            long tailSamples = preset == SPACE
                ? Math.round(sampleRate * 0.85)
                : 0L;
            long totalSamples = inputSamples + tailSamples;

            if (totalSamples * 2L > 0xFFFFFFFFL - 36L) {
                throw new IOException("El WAV es demasiado largo.");
            }

            Processor processor = new Processor(sampleRate, preset);
            byte[] block = new byte[8192];
            long completed = 0L;
            float peak = 0f;
            int lastProgress = -1;

            while (completed < inputSamples) {
                checkInterrupted();

                int count = (int) Math.min(
                    block.length / 2,
                    inputSamples - completed
                );

                source.readFully(block, 0, count * 2);

                for (int i = 0; i < count; i++) {
                    int lo = block[i * 2] & 0xFF;
                    int hi = block[i * 2 + 1] & 0xFF;
                    short pcm = (short) (lo | (hi << 8));

                    float y = processor.next(pcm / 32768f);
                    intermediate.writeFloat(y);
                    peak = Math.max(peak, Math.abs(y));
                }

                completed += count;
                int progress = (int) (completed * 80L / totalSamples);
                if (progress != lastProgress) {
                    report(callback, progress);
                    lastProgress = progress;
                }
            }

            for (long i = 0; i < tailSamples; i++) {
                if (i % 4096L == 0) checkInterrupted();

                float y = processor.next(0f);
                intermediate.writeFloat(y);
                peak = Math.max(peak, Math.abs(y));
            }

            report(callback, 80);

            // Techo seguro ~ -1 dBFS para evitar saturacion digital.
            float safeGain = peak > 0.89f ? 0.89f / peak : 1f;
            int fadeSamples = Math.max(1, sampleRate * 5 / 1000);

            intermediate.seek(0);

            put32(header, 4, 36L + totalSamples * 2L);
            put32(header, 40, totalSamples * 2L);

            try (RandomAccessFile destination =
                     new RandomAccessFile(output, "rw")) {

                destination.setLength(0);
                destination.write(header);

                long written = 0L;

                while (written < totalSamples) {
                    checkInterrupted();

                    int count = (int) Math.min(
                        block.length / 2,
                        totalSamples - written
                    );

                    for (int i = 0; i < count; i++) {
                        long position = written + i;
                        float y = intermediate.readFloat() * safeGain;

                        float fade = Math.min(
                            1f,
                            Math.min(
                                position / (float) fadeSamples,
                                (totalSamples - 1L - position)
                                    / (float) fadeSamples
                            )
                        );

                        y *= Math.max(0f, fade);

                        int pcm = Math.round(y * 32767f);
                        pcm = Math.max(-32768, Math.min(32767, pcm));

                        block[i * 2] = (byte) (pcm & 0xFF);
                        block[i * 2 + 1] = (byte) ((pcm >> 8) & 0xFF);
                    }

                    destination.write(block, 0, count * 2);
                    written += count;

                    int progress = 80 +
                        (int) (written * 20L / totalSamples);

                    if (progress != lastProgress) {
                        report(callback, progress);
                        lastProgress = progress;
                    }
                }
            }

            report(callback, 100);
        }
    }

    private static final class Biquad {
        private final float b0, b1, b2, a1, a2;
        private float z1, z2;

        private Biquad(
                double b0, double b1, double b2,
                double a0, double a1, double a2) {
            this.b0 = (float) (b0 / a0);
            this.b1 = (float) (b1 / a0);
            this.b2 = (float) (b2 / a0);
            this.a1 = (float) (a1 / a0);
            this.a2 = (float) (a2 / a0);
        }

        float process(float x) {
            float y = b0 * x + z1;
            z1 = b1 * x - a1 * y + z2;
            z2 = b2 * x - a2 * y;
            return y;
        }

        static Biquad highPass(int sampleRate, double freq, double q) {
            double f = Math.min(freq, sampleRate * 0.42);
            double w0 = 2.0 * Math.PI * f / sampleRate;
            double cos = Math.cos(w0);
            double alpha = Math.sin(w0) / (2.0 * q);
            return new Biquad(
                (1.0 + cos) / 2.0,
                -(1.0 + cos),
                (1.0 + cos) / 2.0,
                1.0 + alpha,
                -2.0 * cos,
                1.0 - alpha
            );
        }

        static Biquad peaking(
                int sampleRate, double freq, double q, double gainDb) {
            double f = Math.min(freq, sampleRate * 0.42);
            double A = Math.pow(10.0, gainDb / 40.0);
            double w0 = 2.0 * Math.PI * f / sampleRate;
            double cos = Math.cos(w0);
            double alpha = Math.sin(w0) / (2.0 * q);
            return new Biquad(
                1.0 + alpha * A,
                -2.0 * cos,
                1.0 - alpha * A,
                1.0 + alpha / A,
                -2.0 * cos,
                1.0 - alpha / A
            );
        }

        static Biquad highShelf(
                int sampleRate, double freq, double slope, double gainDb) {
            double f = Math.min(freq, sampleRate * 0.42);
            double A = Math.pow(10.0, gainDb / 40.0);
            double w0 = 2.0 * Math.PI * f / sampleRate;
            double cos = Math.cos(w0);
            double sin = Math.sin(w0);
            double alpha = sin / 2.0 *
                Math.sqrt((A + 1.0 / A) * (1.0 / slope - 1.0) + 2.0);
            double twoSqrtAAlpha = 2.0 * Math.sqrt(A) * alpha;
            return new Biquad(
                A * ((A + 1.0) + (A - 1.0) * cos + twoSqrtAAlpha),
                -2.0 * A * ((A - 1.0) + (A + 1.0) * cos),
                A * ((A + 1.0) + (A - 1.0) * cos - twoSqrtAAlpha),
                (A + 1.0) - (A - 1.0) * cos + twoSqrtAAlpha,
                2.0 * ((A - 1.0) - (A + 1.0) * cos),
                (A + 1.0) - (A - 1.0) * cos - twoSqrtAAlpha
            );
        }

        static Biquad bandPass(int sampleRate, double freq, double q) {
            double f = Math.min(freq, sampleRate * 0.42);
            double w0 = 2.0 * Math.PI * f / sampleRate;
            double cos = Math.cos(w0);
            double alpha = Math.sin(w0) / (2.0 * q);
            return new Biquad(
                alpha,
                0.0,
                -alpha,
                1.0 + alpha,
                -2.0 * cos,
                1.0 - alpha
            );
        }
    }

    private static final class Processor {
        private final Biquad highPass;
        private final Biquad mudCut;
        private final Biquad presence;
        private final Biquad air;
        private final Biquad sibilanceBand;
        private final Biquad spaceHighPass;

        private final float deEssAttack;
        private final float deEssRelease;
        private final float deEssSmooth;
        private final float compAttack;
        private final float compRelease;
        private final float compSmooth;
        private final float makeupGain;
        private final float satNorm;
        private final float duckAttack;
        private final float duckRelease;

        private float sibilanceEnv;
        private float deEssGain = 1f;
        private float compEnv;
        private float compGain = 1f;
        private float voiceEnv;

        private final float[][] delays;
        private final int[] positions;
        private final float wet;

        Processor(int sampleRate, int preset) {
            highPass = Biquad.highPass(sampleRate, 85.0, 0.707);
            mudCut = Biquad.peaking(sampleRate, 300.0, 1.2, -2.5);
            presence = Biquad.peaking(sampleRate, 3200.0, 1.0, 3.0);
            air = Biquad.highShelf(sampleRate, 10000.0, 1.0, 3.5);
            sibilanceBand = Biquad.bandPass(sampleRate, 6500.0, 2.0);
            spaceHighPass = Biquad.highPass(sampleRate, 260.0, 0.707);

            deEssAttack = coefficient(0.001, sampleRate);
            deEssRelease = coefficient(0.030, sampleRate);
            deEssSmooth = coefficient(0.002, sampleRate);

            compAttack = coefficient(0.006, sampleRate);
            compRelease = coefficient(0.100, sampleRate);
            compSmooth = coefficient(0.004, sampleRate);

            // Empuje vocal: +5.0 dB en Limpia, +5.5 dB en Espacio.
            makeupGain = preset == SPACE ? 1.88f : 1.78f;
            satNorm = (float) Math.tanh(1.25);

            duckAttack = coefficient(0.012, sampleRate);
            duckRelease = coefficient(0.220, sampleRate);

            wet = preset == SPACE ? 0.24f : 0f;

            if (preset == SPACE) {
                double[] seconds = {0.037, 0.053, 0.071, 0.097};
                delays = new float[seconds.length][];
                positions = new int[seconds.length];

                for (int i = 0; i < seconds.length; i++) {
                    delays[i] = new float[
                        Math.max(1, (int) Math.round(sampleRate * seconds[i]))
                    ];
                }
            } else {
                delays = new float[0][];
                positions = new int[0];
            }
        }

        float next(float input) {
            // 1. Limpieza + presencia + brillo (air)
            float x = highPass.process(input);
            x = mudCut.process(x);
            x = presence.process(x);
            x = air.process(x);

            // 2. De-esser suave para controlar "S" fuertes
            float sib = Math.abs(sibilanceBand.process(x));
            float sibCoeff = sib > sibilanceEnv ? deEssAttack : deEssRelease;
            sibilanceEnv = sibCoeff * sibilanceEnv + (1f - sibCoeff) * sib;

            float sibTarget = 1f;
            if (sibilanceEnv > 0.075f) {
                float over = sibilanceEnv / 0.075f;
                sibTarget = Math.max(0.55f, (float) Math.pow(1.0 / over, 0.6));
            }
            deEssGain = deEssSmooth * deEssGain + (1f - deEssSmooth) * sibTarget;
            x *= deEssGain;

            // 3. Compresor 3.5:1 sobre -18 dBFS con empuje de salida
            float mag = Math.abs(x);
            float cCoeff = mag > compEnv ? compAttack : compRelease;
            compEnv = cCoeff * compEnv + (1f - cCoeff) * mag;

            float threshold = 0.1259f;
            float cTarget = 1f;
            if (compEnv > threshold) {
                cTarget = (float) Math.pow(
                    threshold / compEnv,
                    1.0 - 1.0 / 3.5
                );
            }
            compGain = compSmooth * compGain + (1f - compSmooth) * cTarget;
            float dry = x * compGain * makeupGain;

            // 4. Saturacion calida suave (da cuerpo y fuerza sin rajar)
            dry = (float) (Math.tanh(dry * 1.25) / satNorm);

            if (wet == 0f) return dry;

            // 5. Ambiente con corte de graves y ducking por la voz
            float absDry = Math.abs(dry);
            float dCoeff = absDry > voiceEnv ? duckAttack : duckRelease;
            voiceEnv = dCoeff * voiceEnv + (1f - dCoeff) * absDry;
            float duck = 1f - Math.min(0.60f, voiceEnv * 1.6f);

            float spaceInput = spaceHighPass.process(dry);
            float space = 0f;

            for (int i = 0; i < delays.length; i++) {
                int p = positions[i];
                float delayed = delays[i][p];

                delays[i][p] = spaceInput + delayed * 0.50f;
                space += delayed;

                positions[i] = (p + 1) % delays[i].length;
            }

            return dry + wet * duck * (space / delays.length);
        }

        private static float coefficient(double seconds, int rate) {
            return (float) Math.exp(-1.0 / (seconds * rate));
        }
    }

    private static void checkInterrupted() throws IOException {
        if (Thread.currentThread().isInterrupted()) {
            throw new IOException("Procesamiento cancelado.");
        }
    }

    private static void report(ProgressCallback callback, int percent) {
        if (callback != null) {
            callback.onProgress(Math.max(0, Math.min(100, percent)));
        }
    }

    private static boolean tag(byte[] bytes, int offset, String text) {
        for (int i = 0; i < text.length(); i++) {
            if ((bytes[offset + i] & 0xFF) != text.charAt(i)) return false;
        }
        return true;
    }

    private static int uint16(byte[] bytes, int offset) {
        return (bytes[offset] & 0xFF) |
            ((bytes[offset + 1] & 0xFF) << 8);
    }

    private static long uint32(byte[] bytes, int offset) {
        return (bytes[offset] & 0xFFL) |
            ((bytes[offset + 1] & 0xFFL) << 8) |
            ((bytes[offset + 2] & 0xFFL) << 16) |
            ((bytes[offset + 3] & 0xFFL) << 24);
    }

    private static void put32(byte[] bytes, int offset, long value) {
        for (int i = 0; i < 4; i++) {
            bytes[offset + i] = (byte) (value >> (i * 8));
        }
    }
}
