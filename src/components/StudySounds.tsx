import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Headphones, Loader2, Music, Pause, Play, Repeat, Trash2, Upload, Volume2, Waves } from 'lucide-react';
import { errorMessage } from '../api';
import { AMBIENT_SOUNDS, AmbientEngine, type AmbientSoundKey } from '../lib/ambientAudio';
import { useToast } from './Toast';

interface LocalTrack {
  id: string;
  name: string;
  fileName: string;
  url: string;
  size: number;
}

const MAX_FILE_BYTES = 60 * 1024 * 1024;

const EMPTY_VOLUMES: Record<AmbientSoundKey, number> = {
  white: 0,
  brown: 0,
  pink: 0,
  binaural: 0,
  drone: 0,
};

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isSupportedAudio(file: File): boolean {
  const lower = file.name.toLowerCase();
  return lower.endsWith('.mp3') || lower.endsWith('.wav');
}

export function StudySounds() {
  const { notify } = useToast();
  const [volumes, setVolumes] = useState<Record<AmbientSoundKey, number>>(EMPTY_VOLUMES);
  const engineRef = useRef<AmbientEngine | null>(null);

  const [tracks, setTracks] = useState<LocalTrack[]>([]);
  const tracksRef = useRef<LocalTrack[]>([]);
  tracksRef.current = tracks;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [musicVolume, setMusicVolume] = useState(80);
  const [switching, setSwitching] = useState(false);
  const currentTrack = tracks.find((track) => track.id === currentId) ?? null;

  function getEngine(): AmbientEngine {
    if (!engineRef.current) engineRef.current = new AmbientEngine();
    return engineRef.current;
  }

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.src = '';
      }
      audioRef.current = null;
      for (const track of tracksRef.current) {
        URL.revokeObjectURL(track.url);
      }
    };
  }, []);

  function handleVolumeChange(key: AmbientSoundKey, rawValue: number) {
    const value = Math.max(0, Math.min(100, Math.round(rawValue)));
    setVolumes((current) => ({ ...current, [key]: value }));
    try {
      void getEngine()
        .setVolume(key, value / 100)
        .catch((error) => notify(errorMessage(error), 'error'));
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  }

  function stopAllAmbient() {
    setVolumes(EMPTY_VOLUMES);
    const engine = engineRef.current;
    if (!engine) return;
    for (const sound of AMBIENT_SOUNDS) {
      void engine.setVolume(sound.key, 0).catch(() => undefined);
    }
  }

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length === 0) return;
    const accepted: LocalTrack[] = [];
    let rejected = 0;
    for (const file of files) {
      if (!isSupportedAudio(file)) {
        rejected += 1;
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        rejected += 1;
        continue;
      }
      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name.replace(/\.(mp3|wav)$/i, '') || file.name,
        fileName: file.name,
        url: URL.createObjectURL(file),
        size: file.size,
      });
    }
    if (accepted.length > 0) {
      setTracks((current) => [...current, ...accepted]);
      notify(
        accepted.length === 1 ? `"${accepted[0].name}" added. It loops when you press play.` : `${accepted.length} tracks added. They loop when you press play.`,
        'success'
      );
    }
    if (rejected > 0) {
      notify('Use MP3 or WAV files up to 60 MB each.', 'error');
    }
  }

  async function playTrack(track: LocalTrack) {
    if (audioRef.current && currentId === track.id) {
      if (audioRef.current.paused) {
        try {
          await audioRef.current.play();
        } catch {
          notify('Could not play this file. Try another file.', 'error');
        }
      } else {
        audioRef.current.pause();
      }
      return;
    }
    audioRef.current?.pause();
    const audio = new Audio(track.url);
    audio.loop = true;
    audio.volume = musicVolume / 100;
    audio.addEventListener('play', () => setPlaying(true));
    audio.addEventListener('pause', () => setPlaying(false));
    audio.addEventListener('error', () => {
      setPlaying(false);
      notify(`"${track.name}" could not be played.`, 'error');
    });
    audioRef.current = audio;
    setCurrentId(track.id);
    setSwitching(true);
    try {
      await audio.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
      notify('Could not play this file. Try another file.', 'error');
    } finally {
      setSwitching(false);
    }
  }

  async function toggleMusic() {
    if (audioRef.current && currentTrack) {
      if (audioRef.current.paused) {
        try {
          await audioRef.current.play();
        } catch {
          notify('Could not play this file. Try another file.', 'error');
        }
      } else {
        audioRef.current.pause();
      }
      return;
    }
    const first = tracks[0];
    if (first) await playTrack(first);
  }

  function removeTrack(track: LocalTrack) {
    if (currentId === track.id) {
      audioRef.current?.pause();
      if (audioRef.current) audioRef.current.src = '';
      audioRef.current = null;
      setCurrentId(null);
      setPlaying(false);
    }
    URL.revokeObjectURL(track.url);
    setTracks((current) => current.filter((entry) => entry.id !== track.id));
  }

  function handleMusicVolume(rawValue: number) {
    const value = Math.max(0, Math.min(100, Math.round(rawValue)));
    setMusicVolume(value);
    if (audioRef.current) audioRef.current.volume = value / 100;
  }

  const anyAmbient = Object.values(volumes).some((value) => value > 0);

  return (
    <section className="card sounds-card" aria-labelledby="sounds-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <Waves size={17} />
          </span>
          <div>
            <h2 id="sounds-title" className="card-title">
              Focus sounds
            </h2>
            <p className="card-sub">Generated live in your browser. Mix your own room tone.</p>
          </div>
        </div>
        <button type="button" className="btn btn-quiet btn-sm" onClick={stopAllAmbient} disabled={!anyAmbient}>
          Stop all
        </button>
      </div>

      <div className="sounds-section">
        <div className="sounds-section-head">
          <span className="field-label">Ambient mixer</span>
          <span className="sounds-hint">Each slider is its own volume.</span>
        </div>
        <div className="sound-grid">
          {AMBIENT_SOUNDS.map((sound) => (
            <div className="sound-row" key={sound.key}>
              <div className="sound-head">
                <span className="sound-name">
                  {sound.label}
                  {sound.hint && (
                    <span className="sound-hint">
                      <Headphones size={11} aria-hidden="true" />
                      {sound.hint}
                    </span>
                  )}
                </span>
                <span className={`sound-value ${volumes[sound.key] > 0 ? 'is-on' : ''}`}>{volumes[sound.key]}%</span>
              </div>
              <input
                type="range"
                className="sound-slider"
                min={0}
                max={100}
                step={1}
                value={volumes[sound.key]}
                onChange={(event) => handleVolumeChange(sound.key, Number(event.target.value))}
                aria-label={`${sound.label} volume`}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="sounds-divider" />

      <div className="sounds-section">
        <div className="sounds-section-head">
          <span className="field-label">My music</span>
          <label className="btn btn-secondary btn-sm music-upload-btn">
            <Upload size={14} aria-hidden="true" />
            Add MP3 or WAV
            <input
              type="file"
              accept=".mp3,.wav,audio/mpeg,audio/wav"
              multiple
              className="visually-hidden"
              aria-label="Upload MP3 or WAV files"
              onChange={handleFiles}
            />
          </label>
        </div>

        {tracks.length === 0 ? (
          <div className="music-empty">
            <span className="music-empty-icon" aria-hidden="true">
              <Music size={19} />
            </span>
            <div>
              <p className="music-empty-title">No custom music yet</p>
              <p className="empty-text">
                Add local MP3 or WAV files. They play on repeat and stay on this device.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="music-player">
              <button
                type="button"
                className="music-play-btn"
                onClick={() => void toggleMusic()}
                aria-label={playing ? 'Pause music' : 'Play music'}
                disabled={switching}
              >
                {switching ? (
                  <Loader2 size={17} className="spin" aria-hidden="true" />
                ) : playing ? (
                  <Pause size={17} aria-hidden="true" />
                ) : (
                  <Play size={17} aria-hidden="true" />
                )}
              </button>
              <div className="music-now">
                <span className="music-now-title">{currentTrack ? currentTrack.name : 'Choose a track'}</span>
                <span className="music-now-meta">
                  <Repeat size={11} aria-hidden="true" />
                  {currentTrack ? 'Repeats on this device' : 'Local files only'}
                </span>
              </div>
              <label className="music-volume">
                <Volume2 size={15} aria-hidden="true" />
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={musicVolume}
                  onChange={(event) => handleMusicVolume(Number(event.target.value))}
                  aria-label="Music volume"
                />
              </label>
            </div>

            <ul className="music-list">
              {tracks.map((track) => {
                const active = currentId === track.id;
                const trackPlaying = active && playing;
                return (
                  <li key={track.id} className={`music-row ${active ? 'is-active' : ''}`}>
                    <span className="music-row-icon" aria-hidden="true">
                      {trackPlaying ? <Waves size={15} /> : <Music size={15} />}
                    </span>
                    <div className="music-row-copy">
                      <span className="music-row-name">{track.name}</span>
                      <span className="music-row-meta">
                        {track.fileName} · {formatSize(track.size)}
                        {trackPlaying ? ' · Playing on repeat' : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() => void playTrack(track)}
                      aria-label={trackPlaying ? `Pause ${track.name}` : `Play ${track.name}`}
                      title={trackPlaying ? 'Pause' : 'Play on repeat'}
                      disabled={switching}
                    >
                      {trackPlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm music-remove"
                      onClick={() => removeTrack(track)}
                      aria-label={`Remove ${track.name}`}
                      title="Remove track"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <p className="sounds-foot">
          Custom tracks loop on this device. The ambient sounds use the Web Audio API and need no files.
        </p>
      </div>
    </section>
  );
}
