// Real-world clips: privacy-friendly, click-to-load YouTube embeds.
// Nothing is requested from YouTube until the visitor taps play, and only
// youtube-nocookie.com is used. One sound source at a time: a playing clip
// pauses the lab's demos, and starting a demo pauses the clip.
import * as audio from '../audio/engine.js';
import { initSeg } from '../core/seg.js';
import { keepInView } from './coach.js';

const ORIGIN = 'https://www.youtube-nocookie.com';
const frames = new Set();

function src({ yt, start, end }) {
  const q = new URLSearchParams({ autoplay: '1', rel: '0', playsinline: '1', enablejsapi: '1', origin: location.origin });
  if (start) q.set('start', start);
  if (end) q.set('end', end);
  return `${ORIGIN}/embed/${encodeURIComponent(yt)}?${q}`;
}

const send = (frame, msg) => frame.contentWindow?.postMessage(JSON.stringify(msg), ORIGIN);
const pause = (frame) => send(frame, { event: 'command', func: 'pauseVideo', args: [] });
const claimFor = (frame) => audio.claim(`clip:${frame.dataset.clip}`, () => pause(frame));

function mount(slot, data, title) {
  const frame = document.createElement('iframe');
  frame.className = 'yt-frame';
  frame.src = src(data);
  frame.title = title;
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.dataset.clip = `${data.yt}-${frames.size}`;
  // Ask the player to report its state, so a clip resumed by hand still claims the speakers.
  frame.addEventListener('load', () => send(frame, { event: 'listening', id: frame.dataset.clip, channel: 'widget' }));
  slot.replaceChildren(frame);
  frames.add(frame);
  claimFor(frame);
  return frame;
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('message', (e) => {
    if (e.origin !== ORIGIN || typeof e.data !== 'string') return;
    let d;
    try {
      d = JSON.parse(e.data);
    } catch {
      return;
    }
    if (d?.event !== 'infoDelivery' || d.info?.playerState !== 1) return; // 1 = playing
    for (const f of frames) if (f.contentWindow === e.source) claimFor(f);
  });
}

export function initMedia(root = document) {
  listen();

  // Clip cards: the facade becomes the player in place.
  root.querySelectorAll('.vcard[data-yt]').forEach((card) => {
    const btn = card.querySelector('.vcard__play');
    const title = card.querySelector('.vcard__t')?.textContent || 'Video';
    btn?.addEventListener('click', () => {
      mount(card.querySelector('.vcard__slot'), card.dataset, title);
      card.classList.add('is-playing');
    });
  });

  // Egyptian example playlists: one shared player above the list.
  root.querySelectorAll('[data-eg]').forEach((eg) => {
    const player = eg.querySelector('[data-eg-player]');
    const lists = [...eg.querySelectorAll('[data-eg-list]')];
    initSeg(eg.querySelector('[data-seg="eg-age"]'), {
      onChange(v) {
        lists.forEach((l) => (l.hidden = l.dataset.egList !== v));
      },
    });
    eg.querySelectorAll('.song[data-yt]').forEach((row) => {
      row.querySelector('.song__play').addEventListener('click', () => {
        const name = row.querySelector('.song__t')?.firstChild?.textContent.trim() || 'Song';
        player.classList.add('is-on');
        mount(player, row.dataset, `${name}, ${row.querySelector('.song__a')?.textContent || ''}`);
        eg.querySelectorAll('.song.is-playing').forEach((r) => r.classList.remove('is-playing'));
        row.classList.add('is-playing');
        keepInView(player);
      });
    });
  });
}
