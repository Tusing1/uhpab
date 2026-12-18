import { useState, type ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export function PasswordField({ className, ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
  const [visible, setVisible] = useState(false);
  const label = props.id === 'confirmPassword' ? 'password confirmation' : 'password';
  return (
    <div className="relative">
      <Input {...props} type={visible ? 'text' : 'password'} spellCheck={false} autoCapitalize="none"
        autoCorrect="off" className={cn('pr-12', className)} />
      <button type="button" aria-controls={props.id} aria-label={(visible ? 'Hide ' : 'Show ') + label}
        disabled={props.disabled}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md text-muted-foreground hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        onClick={() => setVisible(value => !value)}>
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
