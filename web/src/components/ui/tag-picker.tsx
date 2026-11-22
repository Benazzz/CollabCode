import { ToggleGroup } from 'radix-ui'
import { Check } from 'lucide-react'

export function TagPicker({
  label,
  options,
  selected,
  onChange,
}: {
  label: string
  options: { id: number; name: string }[]
  selected: number[]
  onChange: (ids: number[]) => void
}) {
  return (
    <fieldset className="tag-picker">
      <legend>{label}</legend>
      <ToggleGroup.Root
        className="tag-options"
        type="multiple"
        aria-label={label}
        value={selected.map(String)}
        onValueChange={(values) => onChange(values.map(Number))}
      >
        {options.map((option) => (
          <ToggleGroup.Item
            value={String(option.id)}
            key={option.id}
            className={`tag ${selected.includes(option.id) ? 'selected' : ''}`}
          >
            {selected.includes(option.id) && <Check size={13} aria-hidden="true" />}
            {option.name}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    </fieldset>
  )
}
