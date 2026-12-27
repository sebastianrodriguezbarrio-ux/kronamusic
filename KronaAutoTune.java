package com.kronamusic.app;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * Procesador AutoTune offline de KRONA (Java puro, sin interfaz).
 * Lee un WAV mono 16-bit PCM y genera una copia afinada sin alterar el original.
 */
public class KronaAutoTune {

    public static final int SCALE_CHROMATIC = 0;
    public static final int SCALE_MAJOR = 1;
    public static final int SCALE_MINOR = 2;
    public static final int SCALE_PENTATONIC_MINOR = 3;

    public static final String[] NOTE_NAMES = {
        "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"
    };

    public static final String[] SCALE_NAMES = {
        "Cromatica", "Mayor", "Menor", "Penta Menor"
    };

    private static final int[] INTERVALS_CHROMATIC = {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11};
    private static final int[] INTERVALS_MAJOR = {0, 2, 4, 5, 7, 9, 11};
    private static final int[] INTERVALS_MINOR = {0, 2, 3, 5, 7, 8, 10};
    private static final int[] INTERVALS_PENTA_MINOR = {0, 3, 5, 7, 10};

    private static final int WAV_HEADER_SIZE = 44;
    private static final int ANALYSIS_WIN = 1024;
    private static final int ANALYSIS_HOP = 256;
    private static final int GRAIN_SIZE = 1024;
    private static final float MIN_FREQ = 80f;
    private static final float MAX_FREQ = 900f;
    private static final float RMS_GATE = 0.015f;
    private static final float YIN_THRESHOLD = 0.18f;
    private static final float LIMITER_CEILING = 0.89f; // ~ -1 dBFS

    public interface ProgressCallback {
        void onProgress(int percent);
    }

    public static class Result {
        public final int voicedFrames;
        public final int totalFrames;
        public final int sampleRate;

        public Result(int voicedFrames, int totalFrames, int sampleRate) {
            this.voicedFrames = voicedFrames;
            this.totalFrames = totalFrames;
            this.sampleRate = sampleRate;
        }
    }

    public static Result processFile(
            File inputFile,
            File outputFile,
            int rootNote,
            int scaleType,
            float strength,
            ProgressCallback callback) throws IOException {

        if (inputFile == null || !inputFile.exists() || inputFile.length() <= WAV_HEADER_SIZE) {
            throw new IOException("La toma de voz no existe o esta vacia.");
        }

        int clampedRoot = ((rootNote % 12) + 12) % 12;
        float clampedStrength = clamp(strength, 0f, 1f);
        int[] intervals = getIntervals(scaleType);

        int sampleRate = readSampleRate(inputFile);
        float[] input = readMonoPcm16(inputFile);
        int n = input.length;
        if (n < ANALYSIS_WIN) {
            throw new IOException("La toma es demasiado corta para afinar.");
        }

        // 1) Deteccion de tono y calculo de factor de correccion por frame
        int numFrames = Math.max(1, (n - ANALYSIS_WIN) / ANALYSIS_HOP + 1);
        float[] frameRatios = new float[numFrames];
        float[] frameBlend = new float[numFrames];
        float[] diff = new float[Math.max(2, (int) (sampleRate / MIN_FREQ) + 2)];
        float[] cmnd = new float[diff.length];

        float smoothRatio = 1.0f;
        float smoothBlend = 0.0f;
        float smoothCoef = 0.55f - (clampedStrength * 0.42f); // Mas fuerza = ajuste mas rapido
        int voicedCount = 0;

        for (int f = 0; f < numFrames; f++) {
            int offset = f * ANALYSIS_HOP;
            float rms = computeRms(input, offset, ANALYSIS_WIN);
            float targetRatio = 1.0f;
            float targetBlend = 0.0f;

            if (rms >= RMS_GATE && clampedStrength > 0.01f) {
                float freq = detectPitchYin(input, offset, ANALYSIS_WIN, sampleRate, diff, cmnd);
                if (freq >= MIN_FREQ && freq <= MAX_FREQ) {
                    float midi = freqToMidi(freq);
                    float nearest = snapMidiToScale(midi, clampedRoot, intervals);
                    float targetMidi = midi + (nearest - midi) * clampedStrength;
                    float targetFreq = midiToFreq(targetMidi);
                    targetRatio = clamp(targetFreq / freq, 0.5f, 2.0f);
                    targetBlend = 1.0f;
                    voicedCount++;
                }
            }

            smoothRatio = smoothRatio + (targetRatio - smoothRatio) * (1f - smoothCoef);
            smoothBlend = smoothBlend + (targetBlend - smoothBlend) * 0.35f;
            frameRatios[f] = smoothRatio;
            frameBlend[f] = smoothBlend;

            if (callback != null && (f % 40 == 0)) {
                callback.onProgress(Math.round((f * 50f) / numFrames));
            }
        }

        // 2) Desplazamiento de tono con doble ventana Hann (ganancia constante, sin clics)
        float[] output = new float[n];
        float phase = 0f;
        float grainInv = 1f / GRAIN_SIZE;

        for (int i = 0; i < n; i++) {
            int fIdx = i / ANALYSIS_HOP;
            if (fIdx >= numFrames) fIdx = numFrames - 1;
            float ratio = frameRatios[fIdx];
            float blend = frameBlend[fIdx];

            float phaseA = phase;
            float phaseB = phase + 0.5f;
            if (phaseB >= 1f) phaseB -= 1f;

            float winA = 0.5f - 0.5f * (float) Math.cos(2.0 * Math.PI * phaseA);
            float winB = 0.5f - 0.5f * (float) Math.cos(2.0 * Math.PI * phaseB);

            float readA = i + (phaseA - 0.5f) * GRAIN_SIZE;
            float readB = i + (phaseB - 0.5f) * GRAIN_SIZE;

            float wet = sampleLinear(input, readA) * winA + sampleLinear(input, readB) * winB;
            float dry = input[i];
            float mixed = dry * (1f - blend) + wet * blend;

            // Limitador suave para evitar clipping
            if (mixed > LIMITER_CEILING) {
                mixed = LIMITER_CEILING;
            } else if (mixed < -LIMITER_CEILING) {
                mixed = -LIMITER_CEILING;
            }
            output[i] = mixed;

            phase += (1f - ratio) * grainInv;
            if (phase >= 1f) phase -= 1f;
            if (phase < 0f) phase += 1f;

            if (callback != null && (i % 4410 == 0)) {
                callback.onProgress(50 + Math.round((i * 48f) / n));
            }
        }

        // 3) Fundidos suaves de 5 ms en entrada y salida
        int fade = Math.min((sampleRate * 5) / 1000, n / 4);
        for (int i = 0; i < fade; i++) {
            float g = i / (float) fade;
            output[i] *= g;
            output[n - 1 - i] *= g;
        }

        writeMonoPcm16(outputFile, output, sampleRate);
        if (callback != null) callback.onProgress(100);

        return new Result(voicedCount, numFrames, sampleRate);
    }

    private static int[] getIntervals(int scaleType) {
        if (scaleType == SCALE_MAJOR) return INTERVALS_MAJOR;
        if (scaleType == SCALE_MINOR) return INTERVALS_MINOR;
        if (scaleType == SCALE_PENTATONIC_MINOR) return INTERVALS_PENTA_MINOR;
        return INTERVALS_CHROMATIC;
    }

    private static float detectPitchYin(
            float[] buf, int offset, int win, int sr, float[] diff, float[] cmnd) {
        int minLag = Math.max(2, (int) (sr / MAX_FREQ));
        int maxLag = Math.min(diff.length - 1, Math.min(win / 2, (int) (sr / MIN_FREQ)));
        if (maxLag <= minLag + 2) return -1f;

        diff[0] = 0f;
        for (int tau = 1; tau <= maxLag; tau++) {
            float sum = 0f;
            for (int i = 0; i < win - tau; i++) {
                float d = buf[offset + i] - buf[offset + i + tau];
                sum += d * d;
            }
            diff[tau] = sum;
        }

        cmnd[0] = 1f;
        float runningSum = 0f;
        for (int tau = 1; tau <= maxLag; tau++) {
            runningSum += diff[tau];
            cmnd[tau] = (runningSum > 0f) ? (diff[tau] * tau / runningSum) : 1f;
        }

        int bestTau = -1;
        for (int tau = minLag; tau < maxLag; tau++) {
            if (cmnd[tau] < YIN_THRESHOLD) {
                while (tau + 1 < maxLag && cmnd[tau + 1] < cmnd[tau]) {
                    tau++;
                }
                bestTau = tau;
                break;
            }
        }

        if (bestTau < minLag) return -1f;

        // Interpolacion parabolica para precision sub-muestra
        float betterTau = bestTau;
        if (bestTau > minLag && bestTau < maxLag) {
            float s0 = cmnd[bestTau - 1];
            float s1 = cmnd[bestTau];
            float s2 = cmnd[bestTau + 1];
            float denom = (2f * s1 - s2 - s0);
            if (Math.abs(denom) > 1e-6f) {
                betterTau = bestTau + (s2 - s0) / (2f * denom);
            }
        }

        return (betterTau > 0f) ? (sr / betterTau) : -1f;
    }

    private static float freqToMidi(float freq) {
        return 69f + 12f * (float) (Math.log(freq / 440.0) / Math.log(2.0));
    }

    private static float midiToFreq(float midi) {
        return (float) (440.0 * Math.pow(2.0, (midi - 69.0) / 12.0));
    }

    private static float snapMidiToScale(float midi, int rootNote, int[] intervals) {
        int baseOctave = (int) Math.floor((midi - rootNote) / 12f) - 1;
        float bestMidi = midi;
        float bestDist = Float.MAX_VALUE;

        for (int oct = baseOctave; oct <= baseOctave + 2; oct++) {
            for (int interval : intervals) {
                float candidate = (oct * 12) + rootNote + interval;
                float dist = Math.abs(candidate - midi);
                if (dist < bestDist) {
                    bestDist = dist;
                    bestMidi = candidate;
                }
            }
        }
        return bestMidi;
    }

    private static float computeRms(float[] buf, int offset, int len) {
        double sum = 0.0;
        int end = Math.min(buf.length, offset + len);
        int count = end - offset;
        if (count <= 0) return 0f;
        for (int i = offset; i < end; i++) {
            sum += buf[i] * buf[i];
        }
        return (float) Math.sqrt(sum / count);
    }

    private static float sampleLinear(float[] buf, float pos) {
        if (pos <= 0f) return buf[0];
        int last = buf.length - 1;
        if (pos >= last) return buf[last];
        int i0 = (int) pos;
        float frac = pos - i0;
        return buf[i0] + (buf[i0 + 1] - buf[i0]) * frac;
    }

    private static float clamp(float v, float min, float max) {
        return Math.max(min, Math.min(max, v));
    }

    private static int readSampleRate(File wavFile) throws IOException {
        FileInputStream fis = new FileInputStream(wavFile);
        try {
            byte[] h = new byte[WAV_HEADER_SIZE];
            int read = fis.read(h);
            if (read < WAV_HEADER_SIZE) {
                throw new IOException("Encabezado WAV incompleto.");
            }
            int sr = (h[24] & 0xff)
                | ((h[25] & 0xff) << 8)
                | ((h[26] & 0xff) << 16)
                | ((h[27] & 0xff) << 24);
            return (sr >= 8000 && sr <= 96000) ? sr : 44100;
        } finally {
            fis.close();
        }
    }

    private static float[] readMonoPcm16(File wavFile) throws IOException {
        long dataBytes = wavFile.length() - WAV_HEADER_SIZE;
        int numSamples = (int) Math.max(0, dataBytes / 2L);
        float[] samples = new float[numSamples];
        FileInputStream fis = new FileInputStream(wavFile);
        try {
            long skipped = 0;
            while (skipped < WAV_HEADER_SIZE) {
                long s = fis.skip(WAV_HEADER_SIZE - skipped);
                if (s <= 0) break;
                skipped += s;
            }
            byte[] buf = new byte[8192];
            int idx = 0;
            int read;
            while ((read = fis.read(buf)) > 0 && idx < numSamples) {
                int end = read & ~1;
                for (int i = 0; i < end && idx < numSamples; i += 2) {
                    short s = (short) ((buf[i] & 0xff) | (buf[i + 1] << 8));
                    samples[idx++] = s / 32768f;
                }
            }
        } finally {
            fis.close();
        }
        return samples;
    }

    private static void writeMonoPcm16(File wavFile, float[] samples, int sampleRate) throws IOException {
        long dataBytes = samples.length * 2L;
        long totalDataLen = dataBytes + 36L;
        long byteRate = sampleRate * 2L;

        FileOutputStream fos = new FileOutputStream(wavFile);
        try {
            byte[] h = new byte[WAV_HEADER_SIZE];
            h[0] = 'R'; h[1] = 'I'; h[2] = 'F'; h[3] = 'F';
            h[4] = (byte) (totalDataLen & 0xff);
            h[5] = (byte) ((totalDataLen >> 8) & 0xff);
            h[6] = (byte) ((totalDataLen >> 16) & 0xff);
            h[7] = (byte) ((totalDataLen >> 24) & 0xff);
            h[8] = 'W'; h[9] = 'A'; h[10] = 'V'; h[11] = 'E';
            h[12] = 'f'; h[13] = 'm'; h[14] = 't'; h[15] = ' ';
            h[16] = 16; h[17] = 0; h[18] = 0; h[19] = 0;
            h[20] = 1; h[21] = 0;
            h[22] = 1; h[23] = 0;
            h[24] = (byte) (sampleRate & 0xff);
            h[25] = (byte) ((sampleRate >> 8) & 0xff);
            h[26] = (byte) ((sampleRate >> 16) & 0xff);
            h[27] = (byte) ((sampleRate >> 24) & 0xff);
            h[28] = (byte) (byteRate & 0xff);
            h[29] = (byte) ((byteRate >> 8) & 0xff);
            h[30] = (byte) ((byteRate >> 16) & 0xff);
            h[31] = (byte) ((byteRate >> 24) & 0xff);
            h[32] = 2; h[33] = 0;
            h[34] = 16; h[35] = 0;
            h[36] = 'd'; h[37] = 'a'; h[38] = 't'; h[39] = 'a';
            h[40] = (byte) (dataBytes & 0xff);
            h[41] = (byte) ((dataBytes >> 8) & 0xff);
            h[42] = (byte) ((dataBytes >> 16) & 0xff);
            h[43] = (byte) ((dataBytes >> 24) & 0xff);
            fos.write(h);

            byte[] buf = new byte[8192];
            int pos = 0;
            for (int i = 0; i < samples.length; i++) {
                int s = Math.round(clamp(samples[i], -1f, 1f) * 32767f);
                if (s > 32767) s = 32767;
                if (s < -32768) s = -32768;
                buf[pos++] = (byte) (s & 0xff);
                buf[pos++] = (byte) ((s >> 8) & 0xff);
                if (pos >= buf.length) {
                    fos.write(buf, 0, pos);
                    pos = 0;
                }
            }
            if (pos > 0) {
                fos.write(buf, 0, pos);
            }
            fos.flush();
        } finally {
            fos.close();
        }
    }
}
