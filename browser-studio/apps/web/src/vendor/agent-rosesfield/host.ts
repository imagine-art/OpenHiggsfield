import { createContext, useContext, useState, type ReactNode } from 'react';

export type Conversation = { id: string; title: string; summary: string };
type Host = {
  current: string | null;
  data: Conversation[];
  busy: boolean;
  archived: boolean;
  filters: ReactNode;
  isPending: boolean;
  error: string;
  refetch(): void;
  jobs(close?: () => void): ReactNode;
  open(id?: string): void;
  change(id: string, patch: { title: string } | { archived: boolean }): Promise<void>;
};

const Studio = createContext<Host | null>(null);
const Sidebar = createContext<(() => void) | undefined>(undefined);
export const StudioProvider = Studio.Provider;
export const SidebarProvider = Sidebar.Provider;
export const useSidebar = () => useContext(Sidebar);
export const useStudio = () => useContext(Studio)!;

export function useChange(id: string) {
  const { change, archived } = useStudio();
  const [isPending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function mutate(input: { title: string } | undefined, { onSuccess }: { onSuccess(): void }) {
    if (isPending) return;
    setPending(true);
    try {
      await change(id, input ?? { archived: !archived });
      onSuccess();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not change this chat. Check browser storage.');
    } finally { setPending(false); }
  }
  return { isPending, error, mutate };
}
