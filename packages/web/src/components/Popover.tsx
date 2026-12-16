import { useEffect, useRef, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon.tsx';

/** A button that opens a small panel; it closes on Escape or a click outside. */
export function Popover({ label, icon, active, children }: { label: string; icon: IconName; active?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const details = ref.current;
      if (!details?.open) return;
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !details.contains(event.target as Node)) details.open = false;
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);
  return (
    <details ref={ref} className="popover">
      <summary className={active ? 'button active' : 'button'}>
        <Icon name={icon} />
        {label}
      </summary>
      <div className="popover-panel">{children}</div>
    </details>
  );
}
