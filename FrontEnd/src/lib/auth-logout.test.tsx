import { act, fireEvent, render, screen } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/lib/auth";
import { AUTH_INTERNAL, PROXY_API } from "@/lib/routes";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/apiHelper", () => ({
  persistActiveWorkspace: vi.fn(),
  refreshHrSessionIfPossible: vi.fn().mockResolvedValue(null),
}));

function LogoutButton({ onDone }: { onDone: () => void }) {
  const { logout } = useAuth();
  return (
    <button
      onClick={async () => {
        await logout();
        onDone();
      }}
    >
      logout
    </button>
  );
}

function deferredFetch() {
  const resolvers: Array<() => void> = [];
  const fetchMock = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        resolvers.push(() => resolve(new Response(null, { status: 200 })));
      }),
  );
  return { fetchMock, resolveAll: () => resolvers.forEach((resolve) => resolve()) };
}

describe("AuthProvider logout", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("resolves only after the revocation and cookie-clearing requests settle", async () => {
    const { fetchMock, resolveAll } = deferredFetch();
    vi.stubGlobal("fetch", fetchMock);
    const onDone = vi.fn();
    render(
      <AuthProvider>
        <LogoutButton onDone={onDone} />
      </AuthProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByText("logout"));
    });

    const urls = fetchMock.mock.calls.map((call) => (call as unknown[])[0]);
    expect(urls).toEqual(expect.arrayContaining([PROXY_API.authLogout, AUTH_INTERNAL.clearCookies]));
    for (const call of fetchMock.mock.calls) {
      expect((call as unknown[])[1]).toMatchObject({ method: "POST", keepalive: true });
    }
    expect(onDone).not.toHaveBeenCalled();

    await act(async () => {
      resolveAll();
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("does not block the user forever when the network hangs", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    const onDone = vi.fn();
    render(
      <AuthProvider>
        <LogoutButton onDone={onDone} />
      </AuthProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByText("logout"));
    });
    expect(onDone).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
