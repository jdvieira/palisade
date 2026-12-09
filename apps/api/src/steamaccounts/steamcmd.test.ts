import { describe, it, expect } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { classifyDownload, classifyLogin, downloadScript, loginScript, scrub } from "./steamcmd";

describe("loginScript", () => {
  it("quotes every argument so spaces survive", () => {
    expect(loginScript("bob", "pass word", " 12345 ")).toBe('login "bob" "pass word" "12345"\nquit\n');
  });

  it("omits the password to use the cached login", () => {
    expect(loginScript("bob")).toBe('login "bob"\nquit\n');
  });

  it("refuses a quote or line break, which would break out of the script", () => {
    expect(() => loginScript("bob", 'a"b')).toThrow(BadRequestException);
    expect(() => loginScript("bob", "a\nquit")).toThrow(BadRequestException);
  });
});

describe("classifyLogin", () => {
  it("reads a successful sign-in", () => {
    const log =
      "Logging in user 'bob' [U:1:0] to Steam Public...\x1b[0mOK\n" +
      "\x1b[0mWaiting for client config...\x1b[0mOK\n\x1b[0mWaiting for user info...\x1b[0mOK\n";
    expect(classifyLogin(log)).toBe("ok");
  });

  it("reads a sign-in approved in the Steam Mobile app, with SteamCMD's text inside the OK line", () => {
    const log =
      "Please confirm the login in the Steam Mobile app on your phone.\n" +
      "Waiting for confirmation...\nWaiting for confirmation...OK\nWaiting for client config...OK\n" +
      "Waiting for user info...Waiting for compat in post-logon took: 0.120041sOK\nquit\n";
    expect(classifyLogin(log)).toBe("ok");
  });

  it("reads a wrong password, as SteamCMD 1794537082 prints it", () => {
    const log = "Logging in user 'bob' [U:1:0] to Steam Public...\x1b[0mERROR (Invalid Password)\n";
    expect(classifyLogin(log)).toBe("bad-password");
  });

  it("tells an email code from a mobile one", () => {
    expect(classifyLogin("Steam Guard code:FAILED (Account Logon Denied)")).toBe("guard-email");
    expect(classifyLogin("Two-factor code:\nFAILED (Two-factor code mismatch)")).toBe("guard-mobile");
    expect(classifyLogin("Please confirm the login in the Steam Mobile app on your phone.")).toBe("guard-mobile");
  });

  it("reads a rate limit and an unknown failure", () => {
    expect(classifyLogin("FAILED (Rate Limit Exceeded)")).toBe("rate-limited");
    expect(classifyLogin("FAILED (No Connection)")).toBe("failed");
  });
});

describe("scrub", () => {
  it("blanks every secret it is given", () => {
    expect(scrub("user 'bob' pw hunter2 code 123", ["bob", "hunter2", undefined, "123"])).toBe(
      "user '***' pw *** code ***",
    );
  });
});

describe("downloadScript", () => {
  it("installs into the mounted dir with the cached login", () => {
    expect(downloadScript("bob", 223350)).toBe(
      'force_install_dir /game\nlogin "bob"\napp_update 223350 validate\nquit\n',
    );
  });
});

describe("classifyDownload", () => {
  const signedIn = "Logging in using cached credentials.\nWaiting for client config...OK\nWaiting for user info...OK\n";

  it("reads a finished install and an up-to-date one", () => {
    expect(classifyDownload(`${signedIn}Success! App '223350' fully installed.\n`)).toBe("ok");
    expect(classifyDownload(`${signedIn}Success! App '223350' already up to date.\n`)).toBe("ok");
  });

  it("reads an account that does not own the app, as SteamCMD 1794537082 prints it", () => {
    expect(classifyDownload(`${signedIn}ERROR! Failed to install app '223350' (No subscription)\n`)).toBe("not-owned");
  });

  it("reads a cached login Steam no longer accepts", () => {
    expect(classifyDownload("Logging in user 'bob' to Steam Public...FAILED (Invalid Password)\n")).toBe("needs-login");
  });

  it("reads a full disk and an unknown failure", () => {
    expect(classifyDownload(`${signedIn}ERROR! Failed to install app '223350' (Disk write failure)\n`)).toBe("disk-full");
    expect(classifyDownload(`${signedIn}ERROR! Timed out waiting for update\n`)).toBe("failed");
  });
});
