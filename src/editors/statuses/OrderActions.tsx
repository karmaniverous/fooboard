/**
 * Move up, move down and delete for one entry of an ordered list in a
 * status set (its cell statuses, its badges).
 *
 * @module
 */
import { Button } from '@/components/ui/button';
import { move } from '@/lib/lists';

export function OrderActions<T>({
  list,
  index,
  name,
  onChange,
  keepOne = false,
}: {
  list: readonly T[];
  index: number;
  /** The entry's name, for the buttons' names. */
  name: string;
  onChange: (list: T[]) => void;
  /** The list may not become empty. */
  keepOne?: boolean;
}): React.JSX.Element {
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Move ${name} up`}
        disabled={index === 0}
        onClick={() => {
          onChange(move(list, index, -1));
        }}
      >
        ↑
      </Button>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Move ${name} down`}
        disabled={index === list.length - 1}
        onClick={() => {
          onChange(move(list, index, 1));
        }}
      >
        ↓
      </Button>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Delete ${name}`}
        disabled={keepOne && list.length === 1}
        onClick={() => {
          onChange(list.filter((_, j) => j !== index));
        }}
      >
        ×
      </Button>
    </>
  );
}
