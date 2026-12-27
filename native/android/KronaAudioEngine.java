package com.kronamusic.app;

import android.annotation.SuppressLint;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.os.Process;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;

/**
 * Motor nativo de audio de KRONA (sin interfaz).
 * Paso 4: 4 pistas de voz, overdub en vivo, alineacion y exportacion WAV.
 */
public class KronaAudioEngine {

    public static final int SAMPLE_RATE = 44100;
    public static final int MAX_OFFSET_MS = 300;
    public static final int MAX_VOCAL_TRACKS = 4;
    private static final int WAV_HEADER_SIZE = 44;
    private static final int FADE_SAMPLES = (SAMPLE_RATE * 5) / 1000; // 5 ms
    private static final int MIX_CHUNK_BYTES = 2048;

    public interface Listener {
        void onLevel(float level);
        void onElapsedMs(long elapsedMs);
        void onStatus(String message);
        void onPlaybackFinished();
        void onError(String message);
    }

    public interface ExportCallback {
        void onDone(File outputFile);
        void onError(String message);
    }

    private final Listener listener;
    private volatile boolean recording = false;
    private volatile boolean playing = false;
    private volatile boolean exporting = false;
    private volatile float beatVolume = 0.75f;
    private volatile int vocalOffsetMs = 0;

    private final File[] vocalFiles = new File[MAX_VOCAL_TRACKS];
    private final float[] vocalVolumes = new float[MAX_VOCAL_TRACKS];
    private final boolean[] vocalMuted = new boolean[MAX_VOCAL_TRACKS];

    private Thread recordThread;
    private Thread playThread;
    private Thread overdubThread;

    private File beatFile;
    private int activeTrackIndex = 0;
    private String activeSourceName = "";

    public KronaAudioEngine(Listener listener) {
        this.listener = listener;
        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            vocalVolumes[i] = 1.0f;
            vocalMuted[i] = false;
        }
    }

    public boolean isRecording() { return recording; }
    public boolean isPlaying() { return playing; }
    public boolean isExporting() { return exporting; }
    public File getBeatFile() { return beatFile; }
    public String getActiveSourceName() { return activeSourceName; }
    public int getVocalOffsetMs() { return vocalOffsetMs; }
    public int getActiveTrackIndex() { return activeTrackIndex; }

    public void setBeatFile(File file) {
        this.beatFile = file;
    }

    public void setBeatVolume(float volume) {
        this.beatVolume = clamp(volume, 0f, 1.5f);
    }

    public void setVocalOffsetMs(int offsetMs) {
        this.vocalOffsetMs = Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, offsetMs));
    }

    public void setVocalFile(int index, File file) {
        if (isValidTrack(index)) vocalFiles[index] = file;
    }

    public File getVocalFile(int index) {
        return isValidTrack(index) ? vocalFiles[index] : null;
    }

    public void setVocalVolume(int index, float volume) {
        if (isValidTrack(index)) vocalVolumes[index] = clamp(volume, 0f, 1.5f);
    }

    public float getVocalVolume(int index) {
        return isValidTrack(index) ? vocalVolumes[index] : 1.0f;
    }

    public void setVocalMuted(int index, boolean muted) {
        if (isValidTrack(index)) vocalMuted[index] = muted;
    }

    public boolean isVocalMuted(int index) {
        return isValidTrack(index) && vocalMuted[index];
    }

    public boolean hasBeat() {
        return isValidWav(beatFile);
    }

    public boolean hasVocal(int index) {
        return isValidTrack(index) && isValidWav(vocalFiles[index]);
    }

    public boolean hasAnyVocal() {
        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            if (isValidWav(vocalFiles[i])) return true;
        }
        return false;
    }

    public boolean hasAnyActiveVocal() {
        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            if (!vocalMuted[i] && isValidWav(vocalFiles[i])) return true;
        }
        return false;
    }

    public long getVocalDurationSecs(int index) {
        if (!hasVocal(index)) return 0;
        long dataBytes = vocalFiles[index].length() - WAV_HEADER_SIZE;
        return Math.max(0, (dataBytes / 2L) / SAMPLE_RATE);
    }

    public void clearVocalTrack(int index) {
        if (!isValidTrack(index)) return;
        File f = vocalFiles[index];
        if (f != null && f.exists()) {
            //noinspection ResultOfMethodCallIgnored
            f.delete();
        }
    }

    public void startRecording(final int trackIndex, final File outputFile) {
        if (recording || exporting || !isValidTrack(trackIndex)) return;
        stopPlayback();

        recording = true;
        activeTrackIndex = trackIndex;
        vocalFiles[trackIndex] = outputFile;

        final File beat = hasBeat() ? beatFile : null;
        final File[] monitorVocals = new File[MAX_VOCAL_TRACKS];
        final float[] monitorGains = new float[MAX_VOCAL_TRACKS];
        boolean hasMonitor = (beat != null);
        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            if (i != trackIndex && !vocalMuted[i] && isValidWav(vocalFiles[i])) {
                monitorVocals[i] = vocalFiles[i];
                monitorGains[i] = vocalVolumes[i];
                hasMonitor = true;
            }
        }
        final float bGain = beatVolume;
        final int offsetMs = vocalOffsetMs;
        final boolean withMonitor = hasMonitor;

        if (withMonitor) {
            overdubThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    runOverdubMixLoop(beat, bGain, monitorVocals, monitorGains, offsetMs);
                }
            }, "krona-overdub-mix");
            overdubThread.start();
        }

        recordThread = new Thread(new Runnable() {
            @Override
            public void run() {
                runRecordLoop(trackIndex, outputFile, withMonitor);
            }
        }, "krona-record");
        recordThread.start();
    }

    public void stopRecording() {
        recording = false;
        joinThread(recordThread, 1500);
        recordThread = null;
        joinThread(overdubThread, 1000);
        overdubThread = null;
    }

    public void startPlayback() {
        if (exporting) return;
        if (!hasBeat() && !hasAnyActiveVocal()) {
            if (listener != null) listener.onError("No hay beat ni voces activas para reproducir.");
            return;
        }
        stopRecording();
        stopPlayback();
        playing = true;

        final File beat = hasBeat() ? beatFile : null;
        final File[] vocals = snapshotActiveVocals();

        playThread = new Thread(new Runnable() {
            @Override
            public void run() {
                runMixPlayLoop(beat, vocals);
            }
        }, "krona-mix-play");
        playThread.start();
    }

    public void stopPlayback() {
        playing = false;
        joinThread(playThread, 1000);
        playThread = null;
    }

    public void exportMix(final File outputFile, final ExportCallback callback) {
        if (exporting) return;
        if (!hasBeat() && !hasAnyActiveVocal()) {
            if (callback != null) callback.onError("No hay beat ni voces activas para exportar.");
            return;
        }
        stopRecording();
        stopPlayback();
        exporting = true;

        final File beat = hasBeat() ? beatFile : null;
        final float bGain = beatVolume;
        final File[] vocals = snapshotActiveVocals();
        final float[] vGains = new float[MAX_VOCAL_TRACKS];
        System.arraycopy(vocalVolumes, 0, vGains, 0, MAX_VOCAL_TRACKS);
        final int offsetMs = vocalOffsetMs;

        new Thread(new Runnable() {
            @Override
            public void run() {
                runExportMix(beat, bGain, vocals, vGains, offsetMs, outputFile, callback);
            }
        }, "krona-export-mix").start();
    }

    public void release() {
        stopRecording();
        stopPlayback();
    }

    private boolean isValidTrack(int index) {
        return index >= 0 && index < MAX_VOCAL_TRACKS;
    }

    private boolean isValidWav(File f) {
        return f != null && f.exists() && f.length() > WAV_HEADER_SIZE;
    }

    private File[] snapshotActiveVocals() {
        File[] list = new File[MAX_VOCAL_TRACKS];
        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            if (!vocalMuted[i] && isValidWav(vocalFiles[i])) {
                list[i] = vocalFiles[i];
            }
        }
        return list;
    }

    private float clamp(float v, float min, float max) {
        return Math.max(min, Math.min(max, v));
    }

    private void joinThread(Thread t, long timeoutMs) {
        if (t != null) {
            try {
                t.join(timeoutMs);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
        }
    }

    @SuppressLint("MissingPermission")
    private AudioRecord createRecorder(int minBufferBytes) {
        int[] sources = new int[] {
            MediaRecorder.AudioSource.UNPROCESSED,
            MediaRecorder.AudioSource.VOICE_RECOGNITION,
            MediaRecorder.AudioSource.MIC
        };
        String[] names = new String[] {
            "UNPROCESSED (sin filtro)",
            "VOICE_RECOGNITION (limpio)",
            "MIC (estandar)"
        };

        AudioFormat format = new AudioFormat.Builder()
            .setSampleRate(SAMPLE_RATE)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
            .build();

        for (int i = 0; i < sources.length; i++) {
            try {
                AudioRecord rec = new AudioRecord.Builder()
                    .setAudioSource(sources[i])
                    .setAudioFormat(format)
                    .setBufferSizeInBytes(minBufferBytes)
                    .build();
                if (rec.getState() == AudioRecord.STATE_INITIALIZED) {
                    activeSourceName = names[i];
                    return rec;
                }
                rec.release();
            } catch (Exception ignored) {
                // Probar siguiente fuente
            }
        }
        return null;
    }

    private void runRecordLoop(int trackIndex, File outputFile, boolean withMonitor) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);

        int minBuf = AudioRecord.getMinBufferSize(
            SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (minBuf <= 0) minBuf = 4096;
        int bufBytes = Math.max(minBuf * 2, 8192);

        AudioRecord recorder = createRecorder(bufBytes);
        if (recorder == null) {
            recording = false;
            if (listener != null) listener.onError("No se pudo iniciar el microfono.");
            return;
        }

        FileOutputStream fos = null;
        long totalBytes = 0;
        long startNs = System.nanoTime();
        long lastUiMs = 0;

        try {
            fos = new FileOutputStream(outputFile);
            fos.write(new byte[WAV_HEADER_SIZE]);

            byte[] buffer = new byte[Math.min(bufBytes, 4096)];
            recorder.startRecording();
            if (listener != null) {
                listener.onStatus("Grabando Voz " + (trackIndex + 1)
                    + (withMonitor ? " (con mezcla) · " : " · ") + activeSourceName);
            }

            while (recording) {
                int read = recorder.read(buffer, 0, buffer.length);
                if (read > 0) {
                    fos.write(buffer, 0, read);
                    totalBytes += read;

                    long nowMs = (System.nanoTime() - startNs) / 1_000_000L;
                    if (nowMs - lastUiMs >= 60) {
                        lastUiMs = nowMs;
                        float rms = computeRms(buffer, read);
                        if (listener != null) {
                            listener.onLevel(rms);
                            listener.onElapsedMs(nowMs);
                        }
                    }
                }
            }

            fos.flush();
            fos.close();
            fos = null;

            writeWavHeader(outputFile, totalBytes);
            applySoftFades(outputFile, totalBytes);

            if (listener != null) {
                long secs = (totalBytes / 2L) / SAMPLE_RATE;
                listener.onLevel(0f);
                listener.onStatus("Voz " + (trackIndex + 1) + " guardada (" + secs + " s) · " + activeSourceName);
            }
        } catch (IOException e) {
            if (listener != null) listener.onError("Error guardando audio: " + e.getMessage());
        } finally {
            recording = false;
            try { recorder.stop(); } catch (Exception ignored) {}
            recorder.release();
            if (fos != null) {
                try { fos.close(); } catch (IOException ignored) {}
            }
        }
    }

    private AudioTrack createOutputTrack(int minBuf) {
        AudioFormat format = new AudioFormat.Builder()
            .setSampleRate(SAMPLE_RATE)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build();

        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();

        return new AudioTrack.Builder()
            .setAudioAttributes(attrs)
            .setAudioFormat(format)
            .setBufferSizeInBytes(minBuf)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build();
    }

    private void runOverdubMixLoop(File beat, float bGain, File[] vocals, float[] vGains, int offsetMs) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);

        int minBuf = AudioTrack.getMinBufferSize(
            SAMPLE_RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (minBuf <= 0) minBuf = 4096;
        AudioTrack track = createOutputTrack(Math.max(minBuf * 2, 8192));

        FileInputStream beatIn = null;
        FileInputStream[] vocalIns = new FileInputStream[MAX_VOCAL_TRACKS];

        try {
            if (beat != null) beatIn = openWavStream(beat);
            long offsetBytes = msToEvenBytes(offsetMs);
            long vocalDelayRemaining = (offsetBytes > 0) ? offsetBytes : 0L;

            for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
                if (vocals[i] != null) {
                    vocalIns[i] = openWavStream(vocals[i]);
                    if (offsetBytes < 0) skipFully(vocalIns[i], -offsetBytes);
                }
            }

            byte[] bBuf = new byte[MIX_CHUNK_BYTES];
            byte[][] vBufs = new byte[MAX_VOCAL_TRACKS][MIX_CHUNK_BYTES];
            int[] vReads = new int[MAX_VOCAL_TRACKS];
            byte[] mixBuf = new byte[MIX_CHUNK_BYTES];

            track.play();

            while (recording) {
                int count = readAndMixNext(beatIn, bBuf, bGain, vocalIns, vBufs, vReads,
                    vGains, vocalDelayRemaining, mixBuf);
                if (count <= 0) break;
                if (vocalDelayRemaining > 0) {
                    vocalDelayRemaining = Math.max(0L, vocalDelayRemaining - count);
                }
                track.write(mixBuf, 0, count);
            }
        } catch (IOException ignored) {
        } finally {
            try { track.stop(); } catch (Exception ignored) {}
            track.release();
            closeStreams(beatIn, vocalIns);
        }
    }

    private void runMixPlayLoop(File beat, File[] vocals) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);

        int minBuf = AudioTrack.getMinBufferSize(
            SAMPLE_RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (minBuf <= 0) minBuf = 4096;
        AudioTrack track = createOutputTrack(Math.max(minBuf * 2, 8192));

        FileInputStream beatIn = null;
        FileInputStream[] vocalIns = new FileInputStream[MAX_VOCAL_TRACKS];
        long bytesPlayed = 0;
        long lastUiMs = 0;

        try {
            if (beat != null) beatIn = openWavStream(beat);
            long offsetBytes = msToEvenBytes(vocalOffsetMs);
            long vocalDelayRemaining = (offsetBytes > 0) ? offsetBytes : 0L;

            int activeCount = 0;
            for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
                if (vocals[i] != null) {
                    vocalIns[i] = openWavStream(vocals[i]);
                    if (offsetBytes < 0) skipFully(vocalIns[i], -offsetBytes);
                    activeCount++;
                }
            }

            byte[] bBuf = new byte[MIX_CHUNK_BYTES];
            byte[][] vBufs = new byte[MAX_VOCAL_TRACKS][MIX_CHUNK_BYTES];
            int[] vReads = new int[MAX_VOCAL_TRACKS];
            byte[] mixBuf = new byte[MIX_CHUNK_BYTES];

            track.play();
            if (listener != null) {
                listener.onStatus("Reproduciendo mezcla (" + (beat != null ? "beat + " : "")
                    + activeCount + " voz" + (activeCount == 1 ? "" : "es") + ")...");
            }

            while (playing) {
                int count = readAndMixNext(beatIn, bBuf, beatVolume, vocalIns, vBufs, vReads,
                    vocalVolumes, vocalDelayRemaining, mixBuf);
                if (count <= 0) break;
                if (vocalDelayRemaining > 0) {
                    vocalDelayRemaining = Math.max(0L, vocalDelayRemaining - count);
                }

                track.write(mixBuf, 0, count);
                bytesPlayed += count;

                long ms = (bytesPlayed / 2L) * 1000L / SAMPLE_RATE;
                if (ms - lastUiMs >= 80) {
                    lastUiMs = ms;
                    if (listener != null) {
                        listener.onElapsedMs(ms);
                        listener.onLevel(computeRms(mixBuf, count));
                    }
                }
            }
        } catch (IOException e) {
            if (listener != null) listener.onError("Error reproduciendo: " + e.getMessage());
        } finally {
            playing = false;
            try { track.stop(); } catch (Exception ignored) {}
            track.release();
            closeStreams(beatIn, vocalIns);
            if (listener != null) {
                listener.onLevel(0f);
                listener.onPlaybackFinished();
            }
        }
    }

    private void runExportMix(File beat, float bGain, File[] vocals, float[] vGains,
                              int offsetMs, File outputFile, ExportCallback callback) {
        FileInputStream beatIn = null;
        FileInputStream[] vocalIns = new FileInputStream[MAX_VOCAL_TRACKS];
        FileOutputStream fos = null;
        long totalBytes = 0;

        try {
            if (beat != null) beatIn = openWavStream(beat);
            long offsetBytes = msToEvenBytes(offsetMs);
            long vocalDelayRemaining = (offsetBytes > 0) ? offsetBytes : 0L;

            for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
                if (vocals[i] != null) {
                    vocalIns[i] = openWavStream(vocals[i]);
                    if (offsetBytes < 0) skipFully(vocalIns[i], -offsetBytes);
                }
            }

            fos = new FileOutputStream(outputFile);
            fos.write(new byte[WAV_HEADER_SIZE]);

            byte[] bBuf = new byte[MIX_CHUNK_BYTES];
            byte[][] vBufs = new byte[MAX_VOCAL_TRACKS][MIX_CHUNK_BYTES];
            int[] vReads = new int[MAX_VOCAL_TRACKS];
            byte[] mixBuf = new byte[MIX_CHUNK_BYTES];

            while (true) {
