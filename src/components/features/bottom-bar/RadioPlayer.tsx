'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PlayIcon, PauseIcon, SkipBackIcon, SkipForwardIcon, Volume2Icon, VolumeXIcon, Loader2Icon } from 'lucide-react';
import type { BottomBarSettings } from '@/app/actions/bottom-bar-settings';
import type { RadioStationKind } from '@/lib/prisma-shared';
import { soundCloudEmbedSrc } from '@/lib/radio-station-kind';

interface RadioStation {
  id: string;
  name: string;
  url: string;
  kind: RadioStationKind;
  embedUrl: string | null;
  genre: string | null;
  language: string | null;
}

interface RadioPlayerProps {
  stations: RadioStation[];
  settings: BottomBarSettings;
  onSettingsChange: (update: Partial<BottomBarSettings>) => void;
}

interface VolumeControlProps {
  volume: number;
  show: boolean;
  onToggle: () => void;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

function VolumeControl({ volume, show, onToggle, onChange }: Readonly<VolumeControlProps>) {
  const { t } = useTranslation('common');
  return (
    <div className="relative hidden sm:block">
      <button
        onClick={onToggle}
        className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
        aria-label={t('bottomBar.radio.volume')}
      >
        {volume === 0 ? <VolumeXIcon className="h-3 w-3" /> : <Volume2Icon className="h-3 w-3" />}
      </button>
      {show && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700">
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={onChange}
            className="w-20 h-1 accent-emerald-500"
            aria-label={t('bottomBar.radio.volume')}
          />
        </div>
      )}
    </div>
  );
}

export function RadioPlayer({ stations, settings, onSettingsChange }: Readonly<RadioPlayerProps>) {
  const { t } = useTranslation('common');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [showVolume, setShowVolume] = useState(false);
  // SoundCloud renders as an embed iframe. Keep the src null until the user
  // presses play so the external network request is never made on first render
  // (keeps E2E offline — see e2e/helpers/network.ts blockExternalMedia).
  const [embedSrc, setEmbedSrc] = useState<string | null>(null);

  const currentStationIndex = stations.findIndex((s) => s.id === settings.lastStationId);
  const currentStation = currentStationIndex >= 0 ? stations[currentStationIndex] : stations[0];

  const playAudio = useCallback((station: RadioStation) => {
    audioRef.current ??= new Audio();
    const audio = audioRef.current;
    audio.pause();
    audio.src = station.url;
    audio.volume = settings.radioVolume;
    audio.play().then(() => {
      setIsPlaying(true);
      setIsLoading(false);
    }).catch(() => {
      setIsPlaying(false);
      setIsLoading(false);
      setHasError(true);
    });
  }, [settings.radioVolume]);

  const playStation = useCallback((station: RadioStation | undefined) => {
    if (!station) return;
    setHasError(false);

    if (station.kind === 'SOUNDCLOUD') {
      audioRef.current?.pause();
      setEmbedSrc(soundCloudEmbedSrc(station.url, station.embedUrl));
      setIsPlaying(true);
      setIsLoading(false);
    } else {
      setEmbedSrc(null);
      setIsLoading(true);
      playAudio(station);
    }

    onSettingsChange({ lastStationId: station.id });
  }, [playAudio, onSettingsChange]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const togglePlay = useCallback(() => {
    if (!currentStation) return;

    if (currentStation.kind === 'SOUNDCLOUD') {
      // The iframe owns its own transport; toggle just mounts/unmounts it.
      if (embedSrc) {
        setEmbedSrc(null);
        setIsPlaying(false);
      } else {
        playStation(currentStation);
      }
      return;
    }

    if (!audioRef.current?.src) {
      playStation(currentStation);
      return;
    }

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => {
        setIsPlaying(true);
      }).catch(() => {
        setIsPlaying(false);
        setHasError(true);
      });
    }
  }, [isPlaying, currentStation, embedSrc, playStation]);

  const nextStation = useCallback(() => {
    if (stations.length === 0) return;
    const nextIdx = (currentStationIndex + 1) % stations.length;
    playStation(stations[nextIdx]);
  }, [stations, currentStationIndex, playStation]);

  const prevStation = useCallback(() => {
    if (stations.length === 0) return;
    const prevIdx = (currentStationIndex - 1 + stations.length) % stations.length;
    playStation(stations[prevIdx]);
  }, [stations, currentStationIndex, playStation]);

  const handleVolumeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const vol = Number.parseFloat(e.target.value);
    if (audioRef.current) audioRef.current.volume = vol;
    onSettingsChange({ radioVolume: vol });
  }, [onSettingsChange]);

  const volume = settings.radioVolume;

  if (stations.length === 0) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-gray-400 shrink-0 px-1">
        <VolumeXIcon className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{t('bottomBar.radio.noStations')}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 shrink-0 px-1">
      <button
        onClick={prevStation}
        className="p-1 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
        aria-label={t('bottomBar.radio.prevStation')}
      >
        <SkipBackIcon className="h-3.5 w-3.5" />
      </button>

      <button
        onClick={togglePlay}
        disabled={isLoading}
        className="p-1 text-gray-700 hover:text-emerald-600 dark:text-gray-200 dark:hover:text-emerald-400 transition-colors"
        aria-label={isPlaying ? t('bottomBar.radio.pause') : t('bottomBar.radio.play')}
      >
        {(() => {
          if (isLoading) return <Loader2Icon className="h-4 w-4 animate-spin" />;
          if (hasError) return <VolumeXIcon className="h-4 w-4 text-red-400" />;
          if (isPlaying) return <PauseIcon className="h-4 w-4" />;
          return <PlayIcon className="h-4 w-4" />;
        })()}
      </button>

      <button
        onClick={nextStation}
        className="p-1 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
        aria-label={t('bottomBar.radio.nextStation')}
      >
        <SkipForwardIcon className="h-3.5 w-3.5" />
      </button>

      <span className="text-xs text-gray-600 dark:text-gray-300 truncate max-w-[80px] sm:max-w-[120px]">
        {currentStation?.name ?? t('bottomBar.radio.selectStation')}
      </span>

      {currentStation?.kind !== 'SOUNDCLOUD' && (
        <VolumeControl
          volume={volume}
          show={showVolume}
          onToggle={() => setShowVolume(!showVolume)}
          onChange={handleVolumeChange}
        />
      )}

      {embedSrc && (
        <iframe
          title={t('bottomBar.radio.soundcloudEmbed')}
          src={embedSrc}
          allow="autoplay"
          className="h-0 w-0 border-0"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
