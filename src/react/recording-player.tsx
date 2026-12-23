import type { Recording } from '../core/types.js'

export function RecordingPlayer({ recording }: { recording: Recording }) {
  const name = `${recording.service} ${recording.url.replace(/^https:\/\/[^/]+\//, '')}`
  return (
    <span>
      <iframe width="100%" height={166} title={name} src={embedUrl(recording)} />
      <a href={recording.url} aria-label={name}>
        {recording.service}
      </a>
    </span>
  )
}

function embedUrl(recording: Recording) {
  if (recording.service === 'Suno') return recording.url.replace('/song/', '/embed/')
  const trackUrl = `https://api.soundcloud.com/tracks/${recording.id}`
  return `https://w.soundcloud.com/player/?url=${encodeURIComponent(trackUrl)}`
}
