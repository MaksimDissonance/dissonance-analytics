#!/usr/bin/env node
/**
 * Локальный запуск «Диссонанс Analytics»:
 * 1. находит свободный порт (3000, 3001, ...);
 * 2. запускает `npm run dev` (predev сам проверит Python-окружение);
 * 3. ждёт ответа приложения и открывает браузер;
 * 4. печатает адрес, чтобы его можно было открыть вручную.
 */

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function canListen(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port, "0.0.0.0");
  });
}

async function findFreePort(startPort) {
  for (let port = startPort; port < startPort + 30; port += 1) {
    // eslint-disable-next-line no-await-in-loop
    if (await canListen(port)) return port;
  }
  throw new Error(`Не найден свободный порт в диапазоне ${startPort}–${startPort + 29}.`);
}

function openBrowser(url) {
  try {
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {
    // Браузер не открылся — пользователь откроет адрес вручную.
  }
}

function waitForServer(url, getChild, timeoutMs = 60_000) {
  const startedAt = Date.now();
  return new Promise((resolve) => {
    const check = async () => {
      const child = getChild();
      if (!child || child.exitCode !== null) {
        resolve(false);
        return;
      }
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
        if (response.ok) {
          resolve(true);
          return;
        }
      } catch {
        // Сервер ещё поднимается.
      }
      if (Date.now() - startedAt >= timeoutMs) {
        resolve(false);
        return;
      }
      setTimeout(check, 500);
    };
    void check();
  });
}

const requestedPort = Number.parseInt(process.env.PORT || "3000", 10);
const startPort = Number.isFinite(requestedPort) && requestedPort > 0 ? requestedPort : 3000;
const port = await findFreePort(startPort);
const url = `http://localhost:${port}`;
const env = { ...process.env, PORT: String(port), BROWSER: "none" };

const command =
  process.platform === "win32"
    ? { file: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", `npm run dev -- -p ${port}`] }
    : { file: "npm", args: ["run", "dev", "--", "-p", String(port)] };

const child = spawn(command.file, command.args, {
  cwd: root,
  env,
  stdio: "inherit",
});

let stopping = false;
function stop(signal) {
  if (stopping) return;
  stopping = true;
  if (child.exitCode === null) child.kill(signal === "SIGINT" ? "SIGINT" : "SIGTERM");
}

process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));

child.on("error", (error) => {
  console.error(`Не удалось запустить сервер: ${error.message}`);
  process.exit(1);
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});

const ready = await waitForServer(`${url}/`, () => child);
if (ready) {
  console.log("");
  console.log(`Диссонанс Analytics запущен: ${url}`);
  console.log(`Обзор демо-аудита: ${url}/app`);
  console.log("Если браузер не открылся сам — скопируйте адрес выше в адресную строку.");
  console.log("Остановить приложение: Ctrl+C в этом окне.");
  console.log("");
  if (process.env.DISSONANCE_NO_BROWSER !== "1") openBrowser(`${url}/app`);
} else if (!stopping) {
  console.error(`Сервер не ответил по адресу ${url} за 60 секунд. Проверьте сообщения выше.`);
}
