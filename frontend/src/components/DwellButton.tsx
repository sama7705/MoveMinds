import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useDwellTarget } from '../gesture/hooks';
import { useComfort } from '../settings/ComfortContext';
import { cn } from '../lib/cn';

interface DwellButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'onSelect' | 'children'> {
  onSelect: () => void;
  disabled?: boolean;
  /**
   * Also accept a physical click outside developer mode. Reserved for grown-up-only steps
   * that browsers force to be physical (camera permission recovery) and the teacher page.
   * Every such button is still a dwell target too. Never set this on a student control.
   */
  adultClick?: boolean;
  children: ReactNode | ((state: { progress: number; hovered: boolean }) => ReactNode);
}

/**
 * The single interactive primitive. Primary input is the tracked hand resting on it (dwell).
 * Mouse clicks and Enter/Space only work in developer mode or on `adultClick` buttons.
 */
export function DwellButton({
  onSelect,
  disabled = false,
  adultClick = false,
  className,
  children,
  ...rest
}: DwellButtonProps) {
  const { settings } = useComfort();
  const { ref, progress, hovered, trigger, targetProps } = useDwellTarget(onSelect, { disabled });
  const clickable = settings.devMode || adultClick;

  return (
    <button
      {...rest}
      {...targetProps}
      ref={ref}
      type="button"
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (clickable && !disabled) trigger();
      }}
      className={cn(
        'relative isolate overflow-hidden transition-[transform,box-shadow] duration-150 outline-none',
        'focus-visible:ring-4 focus-visible:ring-brand/40',
        hovered && !disabled && 'scale-[1.02] ring-4 ring-brand/60',
        disabled && 'cursor-not-allowed',
        className,
      )}
    >
      {/* Fill sweeps left→right while the hand holds still: a second, target-local progress cue. */}
      {progress > 0 && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 -z-10 bg-brand/15"
          style={{ width: `${progress * 100}%` }}
        />
      )}
      {typeof children === 'function' ? children({ progress, hovered }) : children}
    </button>
  );
}
