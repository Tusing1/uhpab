
import React from 'react';
import { NavLink } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Menu } from 'lucide-react';
import './navigation.css';
import { 
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface MenuItem {
  label: string;
  href: string;
  icon?: React.ReactNode;
}

interface MobileMenuProps {
  title?: string;
  items: MenuItem[];
}

const MobileMenu: React.FC<MobileMenuProps> = ({ title = 'Menu', items }) => {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="workspace-chrome size-11 text-primary md:hidden">
          <Menu size={20} />
          <span className="sr-only">Open navigation menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="left" aria-describedby={undefined} className="workspace-chrome flex w-80 max-w-[calc(100vw-3rem)] flex-col gap-0 border-border bg-card p-0 text-foreground [&>button]:right-2 [&>button]:top-1.5 [&>button]:grid [&>button]:size-11 [&>button]:place-items-center">
        <SheetHeader className="min-h-14 justify-center border-b border-border pl-5 pr-14 text-left">
          <SheetTitle className="break-words text-base text-primary">{title}</SheetTitle>
        </SheetHeader>
        <nav aria-label={title} className="space-y-1 overflow-y-auto overscroll-contain p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {items.map((item) => (
            <SheetClose asChild key={item.href}>
              <NavLink end
                to={item.href}
                className="workspace-link hover:bg-muted hover:text-primary"
              >
                {item.icon && <span aria-hidden="true" className="shrink-0">{item.icon}</span>}
                <span className="min-w-0 break-words">{item.label}</span>
              </NavLink>
            </SheetClose>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
};

export default MobileMenu;
