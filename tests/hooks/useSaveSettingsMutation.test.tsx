import type { PropsWithChildren } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { useSaveSettingsMutation } from "@/lib/query/mutations";
import { settingsApi } from "@/lib/api";
import type { Settings } from "@/types";

describe("settings session cache invalidation", () => {
  it.each([true, false])(
    "invalidates old scans only when Claude roots change: %s",
    async (changed) => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      });
      const settings = {
        claudeConfigDir: "/primary",
        claudeAdditionalConfigDirs: ["/a"],
      } as Settings;
      queryClient.setQueryData(["settings"], settings);
      queryClient.setQueryData(["sessions"], []);
      for (const key of ["sessionTranscript", "sessionBlockContent"]) {
        queryClient.setQueryData(
          [key, "claude", "/a/file.jsonl"],
          ["old-root"],
        );
        queryClient.setQueryData([key, "codex", "/codex/file.jsonl"], ["keep"]);
      }
      queryClient.setQueryData(
        ["sessionMessages", "claude", "/a/file.jsonl"],
        [],
      );
      queryClient.setQueryData(
        ["sessionMessages", "codex", "/codex/file.jsonl"],
        [],
      );
      const save = vi.spyOn(settingsApi, "save").mockResolvedValue(true);
      const cancel = vi.spyOn(queryClient, "cancelQueries");
      const wrapper = ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );
      const { result, unmount } = renderHook(() => useSaveSettingsMutation(), {
        wrapper,
      });
      await act(async () => {
        await result.current.mutateAsync({
          ...settings,
          claudeAdditionalConfigDirs: changed ? ["/b"] : ["/a"],
        });
      });
      expect(queryClient.getQueryState(["sessions"])?.isInvalidated).toBe(
        changed,
      );
      for (const key of ["sessionTranscript", "sessionBlockContent"]) {
        expect(
          queryClient.getQueryData([key, "claude", "/a/file.jsonl"]),
        ).toEqual(changed ? undefined : ["old-root"]);
        expect(
          queryClient.getQueryData([key, "codex", "/codex/file.jsonl"]),
        ).toEqual(["keep"]);
      }
      expect(
        queryClient.getQueryData([
          "sessionMessages",
          "codex",
          "/codex/file.jsonl",
        ]),
      ).toEqual([]);
      if (changed) {
        expect(cancel).toHaveBeenCalledWith({ queryKey: ["sessions"] });
        expect(
          queryClient.getQueryState([
            "sessionMessages",
            "claude",
            "/a/file.jsonl",
          ]),
        ).toBeUndefined();
      } else expect(cancel).not.toHaveBeenCalled();
      unmount();
      queryClient.clear();
      save.mockRestore();
    },
  );
});

function setup(saved: Partial<Settings>) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient.setQueryData(["settings"], saved as Settings);
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useSaveSettingsMutation(), { wrapper });
  const qoderInvalidated = () =>
    invalidate.mock.calls.some(
      ([filters]) =>
        JSON.stringify(filters?.queryKey) ===
        JSON.stringify(["providers", "qoder"]),
    );
  const workbuddyInvalidated = () =>
    invalidate.mock.calls.some(
      ([filters]) =>
        JSON.stringify(filters?.queryKey) ===
        JSON.stringify(["providers", "workbuddy"]),
    );
  return { result, qoderInvalidated, workbuddyInvalidated };
}

describe("useSaveSettingsMutation", () => {
  it("re-reads the Qoder provider list when the edition changes", async () => {
    const { result, qoderInvalidated } = setup({ qoderEdition: "global" });
    await act(() =>
      result.current.mutateAsync({ qoderEdition: "cn" } as Settings),
    );
    expect(qoderInvalidated()).toBe(true);
  });

  it("treats a language change as an edition change when no edition was chosen", async () => {
    const { result, qoderInvalidated, workbuddyInvalidated } = setup({
      language: "zh",
    });
    await act(() => result.current.mutateAsync({ language: "en" } as Settings));
    expect(qoderInvalidated()).toBe(true);
    expect(workbuddyInvalidated()).toBe(true);
  });

  it("leaves the Qoder provider list alone when the edition stays the same", async () => {
    const { result, qoderInvalidated } = setup({
      qoderEdition: "cn",
      language: "zh",
    });
    await act(() =>
      result.current.mutateAsync({
        qoderEdition: "cn",
        language: "en",
      } as Settings),
    );
    expect(qoderInvalidated()).toBe(false);
  });

  it("re-reads the WorkBuddy provider list only when the WorkBuddy edition changes", async () => {
    const { result, workbuddyInvalidated } = setup({ workbuddyEdition: "cn" });
    await act(() =>
      result.current.mutateAsync({ workbuddyEdition: "global" } as Settings),
    );
    expect(workbuddyInvalidated()).toBe(true);

    const same = setup({ workbuddyEdition: "cn", language: "zh" });
    await act(() =>
      same.result.current.mutateAsync({
        workbuddyEdition: "cn",
        language: "en",
      } as Settings),
    );
    expect(same.workbuddyInvalidated()).toBe(false);
  });
});
