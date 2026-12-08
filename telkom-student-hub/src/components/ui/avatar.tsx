import * as React from 'react';
import Image from 'next/image';
import { User } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string | null;
  alt?: string;
  fallback?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const sizes = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-12 w-12 text-base', xl: 'h-16 w-16 text-lg' };

const Avatar = React.forwardRef<HTMLDivElement, AvatarProps>(
  ({ className, src, alt, fallback, size = 'md', ...props }, ref) => {
    const [failed, setFailed] = React.useState<string | null>(null);
    const initials = fallback?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
    return (
      <div ref={ref} className={cn('relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-rose-100 font-semibold text-rose-800', sizes[size], className)} {...props}>
        {src && src !== failed
          ? <Image fill unoptimized src={src} alt={alt ?? ''} className="object-cover" onError={() => setFailed(src)} />
          : initials || <User className="h-1/2 w-1/2" aria-hidden />}
      </div>
    );
  }
);
Avatar.displayName = 'Avatar';

export { Avatar };
