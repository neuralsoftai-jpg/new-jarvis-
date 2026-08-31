"""
JARVIS Core — Speech-to-Text (faster-whisper)

Handles audio transcription using the faster-whisper library.
Supports configurable model sizes and uses Silero VAD for voice activity detection.
"""

import io
import logging
import numpy as np
from pathlib import Path
from typing import Optional

logger = logging.getLogger("jarvis.stt")


class SpeechToText:
    """
    Speech-to-Text engine using faster-whisper.
    
    Model is loaded once at startup and reused for all transcriptions.
    Accepts raw audio bytes (WAV/PCM) and returns transcribed text.
    """

    def __init__(self, model_size: str = "base", device: str = "cpu", compute_type: str = "int8"):
        """
        Initialize the STT engine.
        
        Args:
            model_size: Whisper model size (tiny, base, small, medium, large-v3)
            device: Compute device ('cpu' or 'cuda')
            compute_type: Quantization type ('int8' for CPU, 'float16' for GPU)
        """
        self.model_size = model_size
        self.device = device
        self.compute_type = compute_type
        self._model = None
        logger.info(f"STT engine configured: model={model_size}, device={device}, compute_type={compute_type}")

    def _load_model(self):
        """Lazily load the whisper model on first use."""
        if self._model is None:
            try:
                from faster_whisper import WhisperModel
                logger.info(f"Loading Whisper model '{self.model_size}'... (this may take a moment on first run)")
                self._model = WhisperModel(
                    self.model_size,
                    device=self.device,
                    compute_type=self.compute_type,
                    cpu_threads=4,
                )
                logger.info(f"Whisper model '{self.model_size}' loaded successfully")
            except ImportError:
                logger.error("faster-whisper is not installed. Run: pip install faster-whisper")
                raise
            except Exception as e:
                logger.error(f"Failed to load Whisper model: {e}")
                raise

    def warmup(self):
        """Warm up the model during startup in the background."""
        try:
            self._load_model()
        except Exception as e:
            logger.warning(f"STT warmup failed: {e}")

    def transcribe(self, audio_data: bytes, language: Optional[str] = None) -> str:
        """
        Transcribe audio bytes to text.
        
        Args:
            audio_data: Raw audio bytes (WAV, WebM, MP3 format expected)
            language: Optional language code (e.g., 'en', 'hi'). None = auto-detect.
            
        Returns:
            Transcribed text string, or empty string if no speech detected.
        """
        self._load_model()

        try:
            # Convert bytes to numpy array for faster-whisper
            audio_array = self._bytes_to_numpy(audio_data)

            if audio_array is None or len(audio_array) == 0:
                logger.warning("Empty audio data received")
                return ""

            # Run transcription with fast greedy decoding, repetition penalty, and context prompt
            initial_prompt = "User speaks in Hindi, Hinglish, or English: kya, kaise, batao, help, JARVIS."
            segments, info = self._model.transcribe(
                audio_array,
                language=language,
                initial_prompt=initial_prompt,
                beam_size=1,
                best_of=1,
                temperature=0.0,
                condition_on_previous_text=False,
                repetition_penalty=1.2,
                no_repeat_ngram_size=3,
                compression_ratio_threshold=2.2,
                no_speech_threshold=0.6,
                vad_filter=True,
                vad_parameters=dict(
                    min_silence_duration_ms=300,
                    speech_pad_ms=150,
                ),
            )

            # Collect all segments into a single text
            text_parts = []
            for segment in segments:
                text_parts.append(segment.text.strip())

            result = " ".join(text_parts).strip()

            # Filter out any repetition loops (e.g. "kya kya kya kya...")
            import re
            result = re.sub(r'(\b\w+\b)(?:\s+\1){2,}', r'\1', result, flags=re.IGNORECASE).strip()

            # If auto-detect wrongly classified as an irrelevant foreign language (e.g. Portuguese 'pt', Welsh 'cy'), retry
            if not language and info.language not in ['en', 'hi', 'ur'] and info.language_probability < 0.85:
                logger.info(f"Unlikely language '{info.language}' detected ({info.language_probability:.2f}), retrying with Hindi/English hint...")
                segments, info = self._model.transcribe(
                    audio_array,
                    initial_prompt="Conversational Hindi and English: kya kar rahe ho, batao, JARVIS, help.",
                    beam_size=1,
                    best_of=1,
                    temperature=0.0,
                    condition_on_previous_text=False,
                    repetition_penalty=1.2,
                    no_repeat_ngram_size=3,
                    compression_ratio_threshold=2.2,
                    vad_filter=True,
                )
                text_parts = [segment.text.strip() for segment in segments]
                result = " ".join(text_parts).strip()
                result = re.sub(r'(\b\w+\b)(?:\s+\1){2,}', r'\1', result, flags=re.IGNORECASE).strip()

            if result:
                logger.info(f"Transcribed ({info.language}, {info.language_probability:.2f}): {result[:80]}...")
            else:
                logger.debug("No speech detected in audio")

            return result

        except Exception as e:
            logger.error(f"Transcription failed: {e}")
            return ""

    def _bytes_to_numpy(self, audio_bytes: bytes) -> Optional[np.ndarray]:
        """
        Convert audio bytes (WebM/Opus, Ogg, MP3, WAV, AAC, PCM) to a 16kHz float32 mono numpy array.
        """
        if not audio_bytes or len(audio_bytes) == 0:
            return None

        # 1. Try decoding with PyAV (supports WebM/Opus from browsers, MP3, WAV, Ogg, AAC)
        try:
            import av
            input_file = io.BytesIO(audio_bytes)
            container = av.open(input_file)
            audio_stream = next((s for s in container.streams if s.type == "audio"), None)
            if audio_stream:
                resampler = av.AudioResampler(format="fltp", layout="mono", rate=16000)
                audio_frames = []
                for frame in container.decode(audio_stream):
                    resampled_frames = resampler.resample(frame)
                    for rf in resampled_frames:
                        audio_frames.append(rf.to_ndarray())
                if audio_frames:
                    arr = np.concatenate(audio_frames, axis=1).squeeze(0)
                    logger.debug(f"PyAV decoded {len(arr)} samples (16kHz mono float32)")
                    return arr
        except Exception as e:
            logger.debug(f"PyAV audio decode fallback: {e}")

        # 2. Try parsing as WAV
        try:
            import wave
            wav_io = io.BytesIO(audio_bytes)
            with wave.open(wav_io, "rb") as wav_file:
                sample_rate = wav_file.getframerate()
                num_channels = wav_file.getnchannels()
                sample_width = wav_file.getsampwidth()
                frames = wav_file.readframes(wav_file.getnframes())

                if sample_width == 2:
                    dtype = np.int16
                elif sample_width == 4:
                    dtype = np.int32
                else:
                    dtype = np.int16

                audio = np.frombuffer(frames, dtype=dtype).astype(np.float32)
                if num_channels > 1:
                    audio = audio.reshape(-1, num_channels).mean(axis=1)

                max_val = np.iinfo(dtype).max
                audio = audio / max_val

                if sample_rate != 16000:
                    audio = self._resample(audio, sample_rate, 16000)

                return audio
        except Exception as e:
            logger.debug(f"WAV decode fallback: {e}")

        # 3. Fallback: treat as raw 16-bit 16kHz PCM
        try:
            audio = np.frombuffer(audio_bytes, dtype=np.int16).astype(np.float32)
            return audio / 32768.0
        except Exception as e:
            logger.error(f"Failed to convert audio bytes to numpy: {e}")
            return None

    def _resample(self, audio: np.ndarray, orig_sr: int, target_sr: int) -> np.ndarray:
        """Simple linear interpolation resampling."""
        if orig_sr == target_sr:
            return audio
        duration = len(audio) / orig_sr
        target_length = int(duration * target_sr)
        indices = np.linspace(0, len(audio) - 1, target_length)
        return np.interp(indices, np.arange(len(audio)), audio).astype(np.float32)

    @property
    def is_loaded(self) -> bool:
        """Check if the model is currently loaded."""
        return self._model is not None
