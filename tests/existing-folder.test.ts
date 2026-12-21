import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

// No network: every request, including the template download, gets a failed response.
const fetchMock = vi.hoisted(() => vi.fn());
vi.mock("node-fetch", () => ({ default: fetchMock }));

const DOWNLOAD_URL = "https://github.com/supertokens/create-supertokens-app/archive/";

async function runCli(args: string[]): Promise<void> {
    process.argv = ["node", "create-supertokens-app", ...args];
    const exited = new Promise<void>((resolve) => {
        vi.spyOn(process, "exit").mockImplementation((() => resolve()) as never);
    });
    vi.resetModules();
    await import("../lib/ts/index.js");
    await exited;
}

describe("when the app folder already exists", () => {
    const originalArgv = process.argv;
    const originalCwd = process.cwd();
    let workDir: string;

    beforeEach(() => {
        vi.stubEnv("USE_LOCAL_TEMPLATES", "false");
        vi.stubGlobal("fetch", fetchMock);
        fetchMock.mockReset();
        fetchMock.mockImplementation(async () => ({
            ok: false,
            body: null,
            json: async () => ({ version: "0.0.0" }),
        }));
        workDir = fs.mkdtempSync(path.join(os.tmpdir(), "create-supertokens-app-"));
        process.chdir(workDir);
    });

    afterEach(() => {
        process.chdir(originalCwd);
        process.argv = originalArgv;
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
        fs.rmSync(workDir, { recursive: true, force: true });
    });

    it.each([
        [
            "my-app",
            [
                "--appname=my-app",
                "--recipe=emailpassword",
                "--frontend=react",
                "--backend=express",
                "--manager=npm",
                "--autostart=false",
            ],
        ],
        ["dashboard-demo", ["--dashboardDemo=true", "--manager=npm", "--autostart=false"]],
    ])("keeps the files in %s and downloads nothing", async (folder, args) => {
        const notes = path.join(workDir, folder, "notes.txt");
        fs.mkdirSync(path.dirname(notes));
        fs.writeFileSync(notes, "my work");
        const errors = vi.spyOn(console, "error").mockImplementation(() => {});
        const logs = vi.spyOn(console, "log").mockImplementation(() => {});

        await runCli(args);

        expect(fs.existsSync(notes)).toBe(true);
        expect(fs.readFileSync(notes, "utf8")).toBe("my work");
        expect(fetchMock.mock.calls.filter(([url]) => String(url).startsWith(DOWNLOAD_URL))).toEqual([]);
        const output = [...errors.mock.calls, ...logs.mock.calls].flat().join("\n");
        expect(output).toContain(`A folder with name "${folder}" already exists`);
    });
});
