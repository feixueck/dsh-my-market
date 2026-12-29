import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

function getResolver() {
  const home = process.env.USERPROFILE || process.env.HOME || "C:/Users/kai";
  const candidates = [
    path.join(home, ".dsh", "profiles", "desktop", "package.json"),
    path.join(home, ".dsh", "profiles", "default", "package.json")
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      return createRequire(c);
    }
  }
  return createRequire(import.meta.url);
}

const req = getResolver();
const z = (await import(pathToFileURL(req.resolve("@deepseek-ai/schemastery")).href)).default;
const { assertNever } = await import(pathToFileURL(req.resolve("@deepseek-ai/dsh-util-values")).href);
const { SessionTitleProviderId, normalizeSessionTitle } = await import(pathToFileURL(req.resolve("@deepseek-ai/dsh-session-title")).href);
const titleLlmModule = await import(pathToFileURL(req.resolve("@deepseek-ai/dsh-session-title-llm")).href);
const {
  SessionTitleLlmConfigFields,
  executeSessionTitleLlm,
  resolveSessionTitleLlmConfig
} = titleLlmModule;
const bindSessionTitleModel = typeof titleLlmModule.bindSessionTitleModel === "function"
  ? titleLlmModule.bindSessionTitleModel
  : undefined;

const name = "title-model-selector";
const inject = [
  "sessionTitle",
  "llm",
  "sessions",
  "webServer"
];

const CONFIG_FILE = "C:\\Users\\kai\\.dsh\\title-model-config.json";
const LOG_FILE = "C:\\Users\\kai\\.dsh\\title-generation.log";

function titleLog(stage, data) {
  try {
    const payload = typeof data === "string" ? data : JSON.stringify(data);
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] [${stage}] ${payload}\n`, "utf-8");
  } catch (e) {}
}

function readUserConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const content = fs.readFileSync(CONFIG_FILE, "utf-8");
      return JSON.parse(content);
    }
  } catch (e) {}
  return { provider: "", model: "" };
}

function writeUserConfig(data) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {}
}

const Config = z.object({
  targetWords: z.number().step(1).min(1).default(5),
  targetCjkCharacters: z.number().step(1).min(1).default(10),
  maxInputBytes: SessionTitleLlmConfigFields.maxInputBytes.default(16384),
  maxOutputTokens: SessionTitleLlmConfigFields.maxOutputTokens.default(2048),
  timeoutMs: SessionTitleLlmConfigFields.timeoutMs.default(90000)
});

function resolveConfig(config) {
  const { targetWords = 5, targetCjkCharacters = 10, ...execution } = config || {};
  return {
    ...resolveSessionTitleLlmConfig({
      maxInputBytes: execution.maxInputBytes ?? 16384,
      maxOutputTokens: execution.maxOutputTokens ?? 2048,
      timeoutMs: execution.timeoutMs ?? 90000
    }),
    targetWords,
    targetCjkCharacters
  };
}

const selectReasoningEffort = (model) => model.reasoning?.efforts[0]?.id;

/** Build a 0.4.0+ title slot that routes to an explicit provider/model. */
function createRouteSlot(route) {
  const target = { provider: route.provider, model: route.model };
  return {
    async resolve(_primary, signal) {
      if (signal && typeof signal.throwIfAborted === "function") signal.throwIfAborted();
      return {
        route: { ...target },
        configure(controls, info) {
          const efforts = info && info.reasoning && info.reasoning.efforts;
          const lowest = Array.isArray(efforts) && efforts.length > 0 ? efforts[0] : undefined;
          const effort = lowest && typeof lowest.id === "string" ? lowest.id : undefined;
          return effort === undefined ? controls : { ...controls, reasoningEffort: effort };
        }
      };
    }
  };
}

function systemPrompt(config, hasCurrentTitle) {
  return [
    "Create a concise title for an AI coding-assistant session from the supplied human messages.",
    "Return only the title on one line, **in plain text of natural language**, with no quotes, prefix, explanation, Markdown, XML, or terminal control codes. No code is allowed.",
    "Use the language of the messages.",
    `Aim for about ${config.targetWords} words in non-CJK languages or ${config.targetCjkCharacters} CJK characters.`,
    "If the messages give little to name, still return a short best-effort title, such as Greeting, instead of explaining.",
    ...hasCurrentTitle ? [
      "An existing title is supplied as currentTitle. If it still accurately describes the main topic or task, return it exactly unchanged.",
      "Follow-up questions, additional details within the same topic, acknowledgements such as \"thanks\", and requests to continue do not by themselves justify a title change.",
      "Do not reword, polish, shorten, or replace synonyms in an adequate title. Keeping its exact wording takes priority over the target length.",
      "Change the title only when the messages materially change or expand the main topic or task so that the existing title is no longer accurate."
    ] : []
  ].join("\n");
}

function frameMessages(messages, currentTitle) {
  if (currentTitle !== undefined) {
    return `Update the session title from this JSON object:\n${JSON.stringify({ currentTitle, messages })}`;
  }
  return `Generate the session title from this JSON array of human messages:\n${JSON.stringify(messages)}`;
}

const EMPHASIS_WRAPPER = /^(?<marker>\*{1,3})(?<inner>\S(?:.*\S)?)\k<marker>$/u;

function titleFromOutput(text) {
  const line = text.split(/\r?\n/u).map((item) => item.trim()).find((item) => item.length > 0) ?? "";
  const groups = EMPHASIS_WRAPPER.exec(line)?.groups;
  const marker = groups?.["marker"];
  const inner = groups?.["inner"];
  return marker === undefined || inner === undefined || inner.includes(marker) ? line : inner;
}

function titleFromResponse(response) {
  if (response.finish.kind === "tool-calls" || response.blocks.some((block) => block.type === "tool-call")) {
    throw new Error("session-title-llm: title output must contain text only");
  }
  // max-tokens 不再直接丢弃：若 reasoning 之后已经产出文本标题，直接接受。
  if (response.finish.kind !== "stop" && response.finish.kind !== "max-tokens") {
    return assertNever(response.finish, "SessionTitleLlmFinish");
  }
  const title = normalizeSessionTitle(
    titleFromOutput(response.blocks.filter((block) => block.type === "text").map((block) => block.text).join(" ")),
    Number.MAX_SAFE_INTEGER
  );
  if (title.length === 0) {
    throw new Error(response.finish.kind === "max-tokens"
      ? "session-title-llm: title output reached maxOutputTokens before any text"
      : "session-title-llm: title model produced no text");
  }
  return title;
}

function apply(ctx, config) {
  const resolved = resolveConfig(config);
  const titleProvider = SessionTitleProviderId(name);
  const useSlotApi = typeof bindSessionTitleModel === "function";
  let boundTitleSlot = null;
  if (useSlotApi) {
    try {
      boundTitleSlot = bindSessionTitleModel(ctx, "bundle");
    } catch (error) {
      titleLog("bind-slot:ERROR", { message: error?.message ?? String(error) });
    }
  }
  titleLog("provider:registered", { name, resolved });

  // 1. 注册 HTTP API 供前端设置页面读取/保存
  ctx.effect(() => {
    return ctx.webServer.register({
      kind: "exact",
      path: "/title-model/api",
      handler: async (req, res) => {
        try {
          if (req.method === "GET") {
            const userConfig = readUserConfig();
            let groups = [];
            try {
              if (ctx.llm?.listProviders) {
                const providers = ctx.llm.listProviders() || [];
                const loaded = await Promise.all(providers.map(async (provider) => {
                  try {
                    const models = await ctx.llm.listModels(provider.id);
                    if (!models || models.length === 0) return null;
                    return {
                      id: provider.id,
                      name: provider.name || provider.id,
                      models: models.map((m) => ({
                        id: m.id,
                        name: m.name || m.id
                      }))
                    };
                  } catch (e) {
                    return null;
                  }
                }));
                groups = loaded.filter((g) => g && g.models && g.models.length > 0);
              }
            } catch (err) {
              ctx.logger?.warn?.("[title-model-selector] list models error:", err);
            }

            res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-cache" });
            res.end(JSON.stringify({ ok: true, config: userConfig, groups }));
            return;
          }
          if (req.method === "POST") {
            let body = "";
            req.on("data", (chunk) => { body += chunk; });
            req.on("end", () => {
              try {
                const parsed = JSON.parse(body || "{}");
                writeUserConfig({
                  provider: String(parsed.provider || "").trim(),
                  model: String(parsed.model || "").trim(),
                  updatedAt: Date.now()
                });
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ ok: true }));
              } catch (err) {
                res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ ok: false, error: String(err) }));
              }
            });
            return;
          }
          res.writeHead(405, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "Method not allowed" }));
        } catch (e) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: String(e) }));
        }
      }
    });
  }, "title-model-selector: HTTP API routes");

  // 2. 注册 Session Title Provider
  ctx.sessionTitle.register({
    id: titleProvider,
    automatic: "all-prompts",
    async generate(request) {
      const sid = request.session?.id ?? "?";
      titleLog("generate:start", {
        session: sid,
        messageCount: request.messages?.length,
        route: request.route,
        currentTitle: request.currentTitle?.title ?? null,
        currentTitleSource: request.currentTitle?.source?.kind ?? null
      });
      try {
        const userConfig = readUserConfig();
        const hasUserRoute = Boolean(userConfig.provider && userConfig.model);
        const currentRoute = request.route;
        const fallbackRoute = currentRoute && currentRoute.provider !== "antigravity"
          ? { provider: currentRoute.provider, model: currentRoute.model }
          : { provider: "workbuddy", model: "hy4flash-free" };
        const explicitRoute = hasUserRoute
          ? { provider: userConfig.provider, model: userConfig.model }
          : fallbackRoute;
        const useHostSlot = useSlotApi && !hasUserRoute && boundTitleSlot !== null;
        const routeSlot = useSlotApi
          ? (useHostSlot ? boundTitleSlot : createRouteSlot(explicitRoute))
          : null;
        let callConfig = { ...resolved };
        if (useSlotApi) {
          if (!useHostSlot) {
            callConfig.provider = explicitRoute.provider;
            callConfig.model = explicitRoute.model;
          }
        } else if (hasUserRoute) {
          callConfig.provider = explicitRoute.provider;
          callConfig.model = explicitRoute.model;
        } else {
          callConfig.provider = fallbackRoute.provider;
          callConfig.model = fallbackRoute.model;
        }

        titleLog("generate:config", {
          session: sid,
          userConfig,
          selectedProvider: callConfig.provider ?? (useHostSlot ? "(host-auxiliary-slot)" : undefined),
          selectedModel: callConfig.model ?? (useHostSlot ? "(host-auxiliary-slot)" : undefined),
          slotApi: useSlotApi,
          useHostSlot,
          maxOutputTokens: callConfig.maxOutputTokens,
          timeoutMs: callConfig.timeoutMs,
          maxInputBytes: callConfig.maxInputBytes
        });

        const messageSeqs = request.messages.map((message) => message.seq);
        const anchor = request.currentTitle?.source.kind === "provider" ? request.currentTitle.title : undefined;
        const framedInput = frameMessages(request.messages, anchor);
        const system = systemPrompt(resolved, anchor !== undefined);
        const MAX_ATTEMPTS = 3;
        let lastError;

        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
          if (request.signal.aborted) throw request.signal.reason ?? new Error("session-title aborted");
          // 每次重试把输出预算翻倍：推理模型的 reasoning 常常先吃掉大部分 token。
          const maxOutputTokens = Math.min(callConfig.maxOutputTokens * (2 ** (attempt - 1)), 8192);
          const attemptConfig = useSlotApi
            ? { maxInputBytes: callConfig.maxInputBytes, maxOutputTokens, timeoutMs: callConfig.timeoutMs }
            : { ...callConfig, maxOutputTokens };
          titleLog("generate:llm-request", {
            session: sid,
            attempt,
            provider: callConfig.provider ?? (useHostSlot ? "(host-auxiliary-slot)" : undefined),
            model: callConfig.model ?? (useHostSlot ? "(host-auxiliary-slot)" : undefined),
            maxOutputTokens: attemptConfig.maxOutputTokens,
            messageSeqs,
            input: framedInput.slice(0, 1200)
          });

          try {
            const response = await executeSessionTitleLlm(ctx, attemptConfig, request, titleProvider, useSlotApi
              ? { slot: routeSlot, system, input: framedInput, messageSeqs }
              : { system, input: framedInput, messageSeqs, selectReasoningEffort });

            titleLog("generate:llm-response", {
              session: sid,
              attempt,
              finish: response.finish,
              model: response.model,
              blocks: response.blocks?.map(b => ({ type: b.type, text: (b.text||"").slice(0,200) }))
            });

            const title = titleFromResponse(response);
            titleLog("generate:success", { session: sid, title, messageSeqs, model: response.model, attempt });
            return { title, messageSeqs, model: response.model };
          } catch (error) {
            lastError = error;
            const code = error?.code ?? "";
            const message = error?.message ?? String(error);
            const retryable = code === "RATE_LIMIT" || code === "TRANSPORT"
              || /maxOutputTokens|no text|Connection error|RATE_LIMIT|rate.?limit|429|timeout|abort/i.test(message);
            titleLog("generate:attempt-error", { session: sid, attempt, code, message: message.slice(0, 300), retryable });
            if (!retryable || attempt === MAX_ATTEMPTS) throw error;
            await new Promise((resolve, reject) => {
              const timer = setTimeout(resolve, 800 * (2 ** (attempt - 1)));
              request.signal.addEventListener("abort", () => {
                clearTimeout(timer);
                reject(request.signal.reason ?? new Error("session-title aborted"));
              }, { once: true });
            });
          }
        }
        throw lastError;
      } catch (error) {
        titleLog("generate:ERROR", {
          session: sid,
          name: error?.name,
          code: error?.code,
          message: error?.message ?? String(error),
          stack: (error?.stack ?? "").slice(0, 1500)
        });
        throw error;
      }
    }
  });
}

export { Config, apply, inject, name };
