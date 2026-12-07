import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

type OptionCheckboxProps = {
  id: string;
  checked: boolean;
  label: string;
  description: string;
  onCheckedChange: (checked: boolean) => void;
};

export function OptionCheckbox({
  id,
  checked,
  label,
  description,
  onCheckedChange,
}: OptionCheckboxProps) {
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        checked={checked}
        className="mt-0.5"
        id={id}
        onCheckedChange={(value: boolean | "indeterminate") =>
          onCheckedChange(value === true)
        }
      />
      <div className="space-y-0.5">
        <Label className="leading-none" htmlFor={id}>
          {label}
        </Label>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}
