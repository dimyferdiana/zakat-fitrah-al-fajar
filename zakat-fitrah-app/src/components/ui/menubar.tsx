import * as React from 'react'
import * as MenubarPrimitive from '@radix-ui/react-menubar'
import { cn } from '@/lib/utils'

const Menubar = React.forwardRef<React.ElementRef<typeof MenubarPrimitive.Root>, React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Root>>(({ className, ...props }, ref) => <MenubarPrimitive.Root ref={ref} className={cn('flex w-max items-center gap-1', className)} {...props} />)
Menubar.displayName = 'Menubar'
const MenubarMenu = MenubarPrimitive.Menu
const MenubarTrigger = React.forwardRef<React.ElementRef<typeof MenubarPrimitive.Trigger>, React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Trigger>>(({ className, ...props }, ref) => <MenubarPrimitive.Trigger ref={ref} className={cn('flex cursor-default select-none items-center rounded-md px-3 py-2 text-sm font-medium outline-none hover:bg-accent focus:bg-accent data-[state=open]:bg-accent', className)} {...props} />)
MenubarTrigger.displayName = 'MenubarTrigger'
const MenubarContent = React.forwardRef<React.ElementRef<typeof MenubarPrimitive.Content>, React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Content>>(({ className, align = 'start', sideOffset = 4, ...props }, ref) => <MenubarPrimitive.Portal><MenubarPrimitive.Content ref={ref} align={align} sideOffset={sideOffset} className={cn('z-50 min-w-52 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md', className)} {...props} /></MenubarPrimitive.Portal>)
MenubarContent.displayName = 'MenubarContent'
const MenubarItem = React.forwardRef<React.ElementRef<typeof MenubarPrimitive.Item>, React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Item>>(({ className, ...props }, ref) => <MenubarPrimitive.Item ref={ref} className={cn('relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50', className)} {...props} />)
MenubarItem.displayName = 'MenubarItem'
export { Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem }
