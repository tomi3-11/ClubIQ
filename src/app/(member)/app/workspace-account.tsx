"use client";

import * as Menu from "@radix-ui/react-dropdown-menu";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useSignOut } from "@/app/(public)/auth/sign-out";
import { Button } from "@/components/ui/button";

export function WorkspaceAccount({ admin, leader, className }: { admin?: boolean; leader?: boolean; className?: string }) {
  const { pending, error, signOut } = useSignOut();
  return (
    <div className={`relative ${className ?? ""}`}>
      <Menu.Root>
        <Menu.Trigger asChild>
          <Button variant="outline" pending={pending} pendingLabel="Signing out…">
            Account <ChevronDown size={16} aria-hidden="true" />
          </Button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content align="end" sideOffset={6} className="ui-menu" aria-label="Account actions">
            <Menu.Item asChild><Link href="/account/profile" className="ui-menu__item">Profile</Link></Menu.Item>
            <Menu.Item asChild><Link href="/account/applications" className="ui-menu__item">My applications</Link></Menu.Item>
            {admin ? <Menu.Item asChild><Link href="/app" className="ui-menu__item">Member workspace</Link></Menu.Item>
              : leader && <Menu.Item asChild><Link href="/admin" className="ui-menu__item">Leadership workspace</Link></Menu.Item>}
            <Menu.Item className="ui-menu__item" disabled={pending} onSelect={signOut}>Sign out</Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {error && <p role="alert" className="ui-field__error absolute end-0 top-full z-10 mt-2 w-56 rounded-lg border border-border bg-surface p-3">
        {error}
      </p>}
    </div>
  );
}
