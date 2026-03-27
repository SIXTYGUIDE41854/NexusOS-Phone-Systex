import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cookieParser());
  app.use(express.json());

  // --- Spotify OAuth Routes ---
  const SPOTIFY_CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
  const SPOTIFY_CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
  const APP_URL = process.env.APP_URL || "";
  const REDIRECT_URI = `${APP_URL}/auth/spotify/callback`;

  async function refreshSpotifyToken(refreshToken: string) {
    if (!SPOTIFY_CLIENT_ID || !SPOTIFY_CLIENT_SECRET) {
      throw new Error("Spotify credentials not configured");
    }

    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: "Basic " + Buffer.from(SPOTIFY_CLIENT_ID + ":" + SPOTIFY_CLIENT_SECRET).toString("base64"),
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
    });

    const data = await response.json();
    if (data.error) throw new Error(data.error_description || data.error);
    return data;
  }

  async function getSpotifyAccessToken(req: any, res: any) {
    let accessToken = req.cookies.spotify_access_token;
    const refreshToken = req.cookies.spotify_refresh_token;

    if (!accessToken && refreshToken) {
      try {
        const data = await refreshSpotifyToken(refreshToken);
        accessToken = data.access_token;
        
        // Update access token cookie
        res.cookie("spotify_access_token", accessToken, {
          httpOnly: true,
          secure: true,
          sameSite: "none",
          maxAge: data.expires_in * 1000,
        });

        // Update refresh token if a new one is provided
        if (data.refresh_token) {
          res.cookie("spotify_refresh_token", data.refresh_token, {
            httpOnly: true,
            secure: true,
            sameSite: "none",
            maxAge: 30 * 24 * 60 * 60 * 1000,
          });
        }
      } catch (error) {
        console.error("Failed to refresh Spotify token:", error);
        return null;
      }
    }

    return accessToken;
  }

  app.get("/api/auth/spotify/url", (req, res) => {
    if (!SPOTIFY_CLIENT_ID) {
      return res.status(500).json({ error: "Spotify Client ID not configured. Please add SPOTIFY_CLIENT_ID to your Secrets." });
    }
    if (!APP_URL) {
      return res.status(500).json({ error: "APP_URL not configured. Please ensure the app is running in the AI Studio environment." });
    }

    const scope = "user-read-private user-read-email user-read-playback-state user-modify-playback-state user-read-currently-playing";
    const params = new URLSearchParams({
      response_type: "code",
      client_id: SPOTIFY_CLIENT_ID,
      scope: scope,
      redirect_uri: REDIRECT_URI,
    });

    res.json({ url: `https://accounts.spotify.com/authorize?${params.toString()}` });
  });

  app.get("/auth/spotify/callback", async (req, res) => {
    const code = req.query.code as string;
    if (!code) return res.status(400).send("No code provided");

    try {
      const response = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: "Basic " + Buffer.from(SPOTIFY_CLIENT_ID + ":" + SPOTIFY_CLIENT_SECRET).toString("base64"),
        },
        body: new URLSearchParams({
          code: code,
          redirect_uri: REDIRECT_URI,
          grant_type: "authorization_code",
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error_description || data.error);

      // Store tokens in cookies with SameSite=None and Secure=true for iframe context
      res.cookie("spotify_access_token", data.access_token, {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        maxAge: data.expires_in * 1000,
      });

      if (data.refresh_token) {
        res.cookie("spotify_refresh_token", data.refresh_token, {
          httpOnly: true,
          secure: true,
          sameSite: "none",
          maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
        });
      }

      res.send(`
        <html>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'SPOTIFY_AUTH_SUCCESS' }, '*');
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Authentication successful. This window should close automatically.</p>
          </body>
        </html>
      `);
    } catch (error: any) {
      console.error("Spotify Auth Error:", error);
      res.status(500).send("Authentication failed: " + error.message);
    }
  });

  app.get("/api/spotify/me", async (req, res) => {
    let token = await getSpotifyAccessToken(req, res);
    if (!token) return res.status(401).json({ error: "Not authenticated" });

    try {
      let response = await fetch("https://api.spotify.com/v1/me", {
        headers: { Authorization: `Bearer ${token}` },
      });

      // If token expired but cookie was still present, try one refresh
      if (response.status === 401) {
        const refreshToken = req.cookies.spotify_refresh_token;
        if (refreshToken) {
          try {
            const data = await refreshSpotifyToken(refreshToken);
            token = data.access_token;
            res.cookie("spotify_access_token", token, {
              httpOnly: true,
              secure: true,
              sameSite: "none",
              maxAge: data.expires_in * 1000,
            });
            // Retry the request with new token
            response = await fetch("https://api.spotify.com/v1/me", {
              headers: { Authorization: `Bearer ${token}` },
            });
          } catch (refreshErr) {
            console.error("Refresh failed during /me:", refreshErr);
          }
        }
      }

      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        let errorData = {};
        if (contentType && contentType.includes("application/json")) {
          errorData = await response.json().catch(() => ({}));
        }
        console.error("Spotify API Error (/me):", response.status, errorData);
        
        let errorMessage = (errorData as any).error?.message || response.statusText;
        if (response.status === 403) {
          errorMessage = "Access Forbidden (403). IMPORTANT: You must add your Spotify account email to the 'Users and Access' section in your Spotify Developer Dashboard while the app is in Development Mode.";
        }

        return res.status(response.status).json({ 
          error: `Spotify API error: ${errorMessage}`,
          details: errorData
        });
      }

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const data = await response.json();
        res.json(data);
      } else {
        res.status(500).json({ error: "Spotify returned non-JSON response" });
      }
    } catch (error: any) {
      console.error("Fetch error (/me):", error);
      res.status(500).json({ error: "Failed to connect to Spotify: " + error.message });
    }
  });

  app.get("/api/spotify/currently-playing", async (req, res) => {
    let token = await getSpotifyAccessToken(req, res);
    if (!token) return res.status(401).json({ error: "Not authenticated" });

    try {
      let response = await fetch("https://api.spotify.com/v1/me/player/currently-playing", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 401) {
        const refreshToken = req.cookies.spotify_refresh_token;
        if (refreshToken) {
          try {
            const data = await refreshSpotifyToken(refreshToken);
            token = data.access_token;
            res.cookie("spotify_access_token", token, {
              httpOnly: true,
              secure: true,
              sameSite: "none",
              maxAge: data.expires_in * 1000,
            });
            response = await fetch("https://api.spotify.com/v1/me/player/currently-playing", {
              headers: { Authorization: `Bearer ${token}` },
            });
          } catch (refreshErr) {
            console.error("Refresh failed during /currently-playing:", refreshErr);
          }
        }
      }

      if (response.status === 204) {
        return res.json({ item: null });
      }

      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        let errorData = {};
        if (contentType && contentType.includes("application/json")) {
          errorData = await response.json().catch(() => ({}));
        }
        console.error("Spotify API Error (/currently-playing):", response.status, errorData);
        
        let errorMessage = (errorData as any).error?.message || response.statusText;
        if (response.status === 403) {
          errorMessage = "Access Forbidden (403). Check your Spotify Developer Dashboard 'Users and Access' settings.";
        }

        return res.status(response.status).json({ 
          error: `Spotify API error: ${errorMessage}`
        });
      }

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const data = await response.json();
        res.json(data);
      } else {
        res.status(500).json({ error: "Spotify returned non-JSON response" });
      }
    } catch (error: any) {
      console.error("Fetch error (/currently-playing):", error);
      res.status(500).json({ error: "Failed to fetch currently playing: " + error.message });
    }
  });

  app.get("/api/spotify/playlists", async (req, res) => {
    let token = await getSpotifyAccessToken(req, res);
    if (!token) return res.status(401).json({ error: "Not authenticated" });

    try {
      let response = await fetch("https://api.spotify.com/v1/me/playlists", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 401) {
        const refreshToken = req.cookies.spotify_refresh_token;
        if (refreshToken) {
          try {
            const data = await refreshSpotifyToken(refreshToken);
            token = data.access_token;
            res.cookie("spotify_access_token", token, {
              httpOnly: true,
              secure: true,
              sameSite: "none",
              maxAge: data.expires_in * 1000,
            });
            response = await fetch("https://api.spotify.com/v1/me/playlists", {
              headers: { Authorization: `Bearer ${token}` },
            });
          } catch (refreshErr) {
            console.error("Refresh failed during /playlists:", refreshErr);
          }
        }
      }

      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        let errorData = {};
        if (contentType && contentType.includes("application/json")) {
          errorData = await response.json().catch(() => ({}));
        }
        console.error("Spotify API Error (/playlists):", response.status, errorData);
        
        let errorMessage = (errorData as any).error?.message || response.statusText;
        if (response.status === 403) {
          errorMessage = "Access Forbidden (403). Check your Spotify Developer Dashboard 'Users and Access' settings.";
        }

        return res.status(response.status).json({ 
          error: `Spotify API error: ${errorMessage}`
        });
      }

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const data = await response.json();
        res.json(data);
      } else {
        res.status(500).json({ error: "Spotify returned non-JSON response" });
      }
    } catch (error: any) {
      console.error("Fetch error (/playlists):", error);
      res.status(500).json({ error: "Failed to fetch playlists: " + error.message });
    }
  });

  app.post("/api/spotify/logout", (req, res) => {
    res.clearCookie("spotify_access_token", { secure: true, sameSite: "none" });
    res.clearCookie("spotify_refresh_token", { secure: true, sameSite: "none" });
    res.json({ success: true });
  });

  // --- Vite Middleware ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
