package com.kronamusic.app;

import android.content.Context;
import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Decodifica un audio (MP3, WAV, M4A, OGG) a WAV PCM 44.1 kHz, 16-bit mono.
 * No usa librerias externas.
 */
public class KronaBeatDecoder {

    private static final int TARGET_RATE = KronaAudioEngine.SAMPLE_RATE;
    private static final int WAV_HEADER_SIZE = 44;

    public static void decodeToWav(Context context, Uri uri, File outWav) throws IOException {
        MediaExtractor extractor = new MediaExtractor();
        MediaCodec codec = null;
        ParcelFileDescriptor pfd = null;
        FileOutputStream fos = null;

        long totalSamplesWritten = 0;

        try {
            pfd = context.getContentResolver().openFileDescriptor(uri, "r");
            if (pfd == null) {
                throw new IOException("No se pudo abrir el archivo seleccionado.");
            }
            extractor.setDataSource(pfd.getFileDescriptor());

            int trackIndex = -1;
            MediaFormat inputFormat = null;
            String mime = null;
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat f = extractor.getTrackFormat(i);
                String m = f.getString(MediaFormat.KEY_MIME);
                if (m != null && m.startsWith("audio/")) {
                    trackIndex = i;
                    inputFormat = f;
                    mime = m;
                    break;
                }
            }

            if (trackIndex < 0 || inputFormat == null || mime == null) {
                throw new IOException("El archivo no contiene pista de audio.");
            }

            extractor.selectTrack(trackIndex);

            int sampleRate = inputFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE)
                    ? inputFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE) : TARGET_RATE;
            int channels = inputFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT)
                    ? inputFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT) : 2;
            int pcmEncoding = inputFormat.containsKey(MediaFormat.KEY_PCM_ENCODING)
                    ? inputFormat.getInteger(MediaFormat.KEY_PCM_ENCODING)
                    : AudioFormat.ENCODING_PCM_16BIT;

            codec = MediaCodec.createDecoderByType(mime);
            codec.configure(inputFormat, null, null, 0);
            codec.start();

            fos = new FileOutputStream(outWav);
            fos.write(new byte[WAV_HEADER_SIZE]);

            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean inputDone = false;
            boolean outputDone = false;

            double srcPos = 0.0;
            float prevSample = 0f;
            boolean hasPrev = false;

            byte[] outBytes = new byte[4096];
            int outByteLen = 0;

            while (!outputDone) {
                if (!inputDone) {
                    int inIndex = codec.dequeueInputBuffer(10000);
                    if (inIndex >= 0) {
                        ByteBuffer inBuf = codec.getInputBuffer(inIndex);
                        if (inBuf != null) {
                            int read = extractor.readSampleData(inBuf, 0);
                            if (read < 0) {
                                codec.queueInputBuffer(
                                        inIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                inputDone = true;
                            } else {
                                codec.queueInputBuffer(
                                        inIndex, 0, read, extractor.getSampleTime(), 0);
                                extractor.advance();
                            }
                        }
                    }
                }

                int outIndex = codec.dequeueOutputBuffer(info, 10000);
                if (outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat outFmt = codec.getOutputFormat();
                    if (outFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                        sampleRate = outFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    }
                    if (outFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                        channels = outFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    }
                    if (outFmt.containsKey(MediaFormat.KEY_PCM_ENCODING)) {
                        pcmEncoding = outFmt.getInteger(MediaFormat.KEY_PCM_ENCODING);
                    }
                } else if (outIndex >= 0) {
                    ByteBuffer outBuf = codec.getOutputBuffer(outIndex);
                    if (outBuf != null && info.size > 0) {
                        outBuf.position(info.offset);
                        outBuf.limit(info.offset + info.size);
                        outBuf.order(ByteOrder.LITTLE_ENDIAN);

                        boolean isFloat = (pcmEncoding == AudioFormat.ENCODING_PCM_FLOAT);
                        int bytesPerSample = isFloat ? 4 : 2;
                        int frameSize = bytesPerSample * Math.max(1, channels);
                        int frameCount = info.size / frameSize;

                        if (frameCount > 0) {
                            float[] mono = new float[frameCount];
                            for (int f = 0; f < frameCount; f++) {
                                float sum = 0f;
                                for (int c = 0; c < channels; c++) {
                                    if (isFloat) {
                                        sum += outBuf.getFloat();
                                    } else {
                                        sum += outBuf.getShort() / 32768f;
                                    }
                                }
                                mono[f] = sum / channels;
                            }

                            double step = (double) sampleRate / (double) TARGET_RATE;
                            if (!hasPrev) {
                                prevSample = mono[0];
                                hasPrev = true;
                            }

                            while (srcPos < frameCount) {
                                int idx = (int) Math.floor(srcPos);
                                float frac = (float) (srcPos - idx);
                                float s0 = (idx == 0) ? prevSample : mono[idx - 1];
                                float s1 = mono[idx];
                                float val = s0 + (s1 - s0) * frac;

                                int pcm = Math.round(val * 32767f);
                                if (pcm > 32767) pcm = 32767;
                                if (pcm < -32768) pcm = -32768;

                                outBytes[outByteLen++] = (byte) (pcm & 0xff);
                                outBytes[outByteLen++] = (byte) ((pcm >> 8) & 0xff);
                                totalSamplesWritten++;

                                if (outByteLen >= outBytes.length) {
                                    fos.write(outBytes, 0, outByteLen);
                                    outByteLen = 0;
                                }

                                srcPos += step;
                            }

                            srcPos -= frameCount;
                            prevSample = mono[frameCount - 1];
                        }
                    }

                    codec.releaseOutputBuffer(outIndex, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                        outputDone = true;
                    }
                }
            }

            if (outByteLen > 0) {
                fos.write(outBytes, 0, outByteLen);
            }
            fos.flush();
            fos.close();
            fos = null;

            writeWavHeader(outWav, totalSamplesWritten * 2L);
        } finally {
            if (fos != null) {
                try { fos.close(); } catch (IOException ignored) {}
            }
            if (codec != null) {
                try { codec.stop(); } catch (Exception ignored) {}
                try { codec.release(); } catch (Exception ignored) {}
            }
            try { extractor.release(); } catch (Exception ignored) {}
            if (pfd != null) {
                try { pfd.close(); } catch (IOException ignored) {}
            }
        }

        if (totalSamplesWritten <= 0) {
            throw new IOException("No se pudo decodificar audio del archivo.");
        }
    }

    private static void writeWavHeader(File wavFile, long dataBytes) throws IOException {
        RandomAccessFile raf = new RandomAccessFile(wavFile, "rw");
        try {
            long totalDataLen = dataBytes + 36;
            long byteRate = TARGET_RATE * 2L;

            byte[] h = new byte[WAV_HEADER_SIZE];
            h[0] = 'R'; h[1] = 'I'; h[2] = 'F'; h[3] = 'F';
            h[4] = (byte) (totalDataLen & 0xff);
            h[5] = (byte) ((totalDataLen >> 8) & 0xff);
            h[6] = (byte) ((totalDataLen >> 16) & 0xff);
            h[7] = (byte) ((totalDataLen >> 24) & 0xff);
            h[8] = 'W'; h[9] = 'A'; h[10] = 'V'; h[11] = 'E';
            h[12] = 'f'; h[13] = 'm'; h[14] = 't'; h[15] = ' ';
            h[16] = 16; h[17] = 0; h[18] = 0; h[19] = 0;
            h[20] = 1; h[21] = 0; // PCM
            h[22] = 1; h[23] = 0; // Mono
            h[24] = (byte) (TARGET_RATE & 0xff);
            h[25] = (byte) ((TARGET_RATE >> 8) & 0xff);
            h[26] = (byte) ((TARGET_RATE >> 16) & 0xff);
            h[27] = (byte) ((TARGET_RATE >> 24) & 0xff);
            h[28] = (byte) (byteRate & 0xff);
            h[29] = (byte) ((byteRate >> 8) & 0xff);
            h[30] = (byte) ((byteRate >> 16) & 0xff);
            h[31] = (byte) ((byteRate >> 24) & 0xff);
            h[32] = 2; h[33] = 0; // Block align
            h[34] = 16; h[35] = 0; // Bits per sample
            h[36] = 'd'; h[37] = 'a'; h[38] = 't'; h[39] = 'a';
            h[40] = (byte) (dataBytes & 0xff);
            h[41] = (byte) ((dataBytes >> 8) & 0xff);
            h[42] = (byte) ((dataBytes >> 16) & 0xff);
            h[43] = (byte) ((dataBytes >> 24) & 0xff);

            raf.seek(0);
            raf.write(h);
        } finally {
            raf.close();
        }
    }
}
