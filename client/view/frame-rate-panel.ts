import { FrameRate } from './frames.ts';
import type { Quality } from './settings.ts';

/** Shows how smoothly the game is drawn, and switches between High and Low. Returns what to call for each frame. */
export function frameRatePanel(quality: Quality, choose: (quality: Quality) => void) {
  const panel = document.createElement('div');
  panel.className = 'frame-rate';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Frame rate');
  const reading = document.createElement('span');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = quality === 'high' ? 'High' : 'Low';
  button.addEventListener('click', () => choose(quality === 'high' ? 'low' : 'high'));
  panel.append(reading, button);
  document.body.append(panel);

  const rate = new FrameRate();
  return (now: number, drawnWith: string) => {
    const read = rate.frameAt(now);
    if (read)
      reading.textContent = `${read.framesPerSecond} fps, slowest ${read.slowestMs} ms, ${drawnWith}`;
  };
}
