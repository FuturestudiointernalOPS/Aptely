import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import RoleApplicationsPage from "./page";
import { getRoleById } from "@/lib/api";
import { publishRoleAction } from "../actions";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
    useParams: () => ({ id: "role-1" }),
    useRouter: () => ({ push: vi.fn(), refresh }),
    useSearchParams: () => new URLSearchParams(),
    usePathname: () => "/fr/company/recruitment/roles/role-1",
}));

vi.mock("@/lib/api", () => ({
    getRoleById: vi.fn(),
    getApplicationsByRole: vi.fn().mockResolvedValue({ data: [], meta: { total: 0 } }),
    evaluateRole: vi.fn(),
    updateApplicationStatus: vi.fn(),
    finalizeSelection: vi.fn(),
    sendSelectionEmails: vi.fn(),
    saveRolePostSheet: vi.fn(),
    relaunchApplicationMatching: vi.fn(),
}));

vi.mock("@/lib/api.waves", () => ({ listWavesForRole: vi.fn().mockResolvedValue([]) }));
vi.mock("@/lib/auth", () => ({ useRequireInstitution: vi.fn() }));
vi.mock("@/lib/workspace", () => ({ useWorkspace: () => ({ hasPermission: () => true }) }));
vi.mock("../actions", () => ({ publishRoleAction: vi.fn() }));
vi.mock("./CandidateDrawer", () => ({ default: () => null }));
vi.mock("./CandidateApplicationModal", () => ({ default: () => null }));
vi.mock("./ApplicationDrawer", () => ({ default: () => null }));
vi.mock("@/components/RoleDnaForm", () => ({ default: () => null }));

const baseRole = {
    roleId: "role-1",
    title: "Backend Engineer",
    description: "Build the API",
    location: "France - Paris",
    type: "CDI",
    createdAt: "2026-12-01T00:00:00.000Z",
    endDate: "",
    applicationsCount: 0,
    shareLink: "abc",
    metadataMissing: false,
    roleDna: { fullFormSnapshot: { name_role: "Backend Engineer" } },
};

const publishButton = () => screen.queryByRole("button", { name: /^(Publier|Publish)$/ });

beforeAll(() => {
    globalThis.IntersectionObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof IntersectionObserver;
});

beforeEach(() => {
    vi.mocked(getRoleById).mockReset();
    vi.mocked(publishRoleAction).mockReset();
    refresh.mockReset();
});

describe("Role page publish button", () => {
    it("shows Publish for a DRAFT role and publishes it", async () => {
        vi.mocked(getRoleById)
            .mockResolvedValueOnce({ ...baseRole, status: "DRAFT" } as never)
            .mockResolvedValueOnce({ ...baseRole, status: "ACTIVE" } as never);
        vi.mocked(publishRoleAction).mockResolvedValue(true);

        render(<RoleApplicationsPage />);
        const button = await waitFor(() => {
            const b = publishButton();
            expect(b).toBeInTheDocument();
            return b!;
        });

        fireEvent.click(button);

        await waitFor(() => expect(publishRoleAction).toHaveBeenCalledWith("role-1"));
        await waitFor(() => expect(publishButton()).not.toBeInTheDocument());
        expect(refresh).toHaveBeenCalled();
    });

    it("does not show Publish for an ACTIVE role", async () => {
        vi.mocked(getRoleById).mockResolvedValue({ ...baseRole, status: "ACTIVE" } as never);

        render(<RoleApplicationsPage />);
        await waitFor(() => expect(screen.getAllByText(/Backend Engineer/).length).toBeGreaterThan(0));
        expect(publishButton()).not.toBeInTheDocument();
    });

    it("blocks publishing when required fields are missing", async () => {
        vi.mocked(getRoleById).mockResolvedValue({ ...baseRole, status: "DRAFT", location: null } as never);

        render(<RoleApplicationsPage />);
        const button = await waitFor(() => {
            const b = publishButton();
            expect(b).toBeInTheDocument();
            return b!;
        });

        fireEvent.click(button);

        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(publishRoleAction).not.toHaveBeenCalled();
    });
});
