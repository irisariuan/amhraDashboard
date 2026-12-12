import { execFileSync } from "node:child_process"

/**
 * The commit this build came from, for the CI/CD page's "Running" row.
 * AMHRA_BUILD_SHA wins, for a build made outside a git checkout.
 */
function buildSha() {
	if (process.env.AMHRA_BUILD_SHA) return process.env.AMHRA_BUILD_SHA
	try {
		return execFileSync("git", ["rev-parse", "HEAD"], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim()
	} catch {
		return ""
	}
}

/** @type {import('next').NextConfig} */
const nextConfig = {
	env: {
		NEXT_PUBLIC_BUILD_SHA: buildSha(),
	},
	// All /api/* traffic is handled by route handlers under app/api, which attach
	// the session/anonymous auth from httpOnly cookies before forwarding to the
	// bot. No rewrite proxy — the browser only ever talks to this origin.
	allowedDevOrigins: ["amhra.xyz"],
	images: {
		remotePatterns: [new URL("https://i.ytimg.com/**")],
	},
	experimental: {
		agentUpgrade: "security",
	},
};

export default nextConfig;
