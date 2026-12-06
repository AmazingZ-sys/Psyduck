type TipTapMark =
  | { type: "bold" | "italic" | "strike" | "code" | "underline" }
  | { type: "link"; attrs: { href: string } };

interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

const t = (text: string, ...marks: TipTapMark[]): TipTapNode =>
  marks.length > 0 ? { type: "text", text, marks } : { type: "text", text };
const b = (text: string): TipTapNode => t(text, { type: "bold" });
const c = (text: string): TipTapNode => t(text, { type: "code" });

const p = (...content: Array<string | TipTapNode>): TipTapNode => ({
  type: "paragraph",
  content: content.map((item) => (typeof item === "string" ? t(item) : item)),
});

const h2 = (text: string): TipTapNode => ({
  type: "heading",
  attrs: { level: 2 },
  content: [t(text)],
});

const h3 = (text: string): TipTapNode => ({
  type: "heading",
  attrs: { level: 3 },
  content: [t(text)],
});

const quote = (...paragraphs: TipTapNode[]): TipTapNode => ({
  type: "blockquote",
  content: paragraphs,
});

const li = (...paragraphs: TipTapNode[]): TipTapNode => ({
  type: "listItem",
  content: paragraphs,
});

const ul = (...items: TipTapNode[]): TipTapNode => ({
  type: "bulletList",
  content: items,
});

const ol = (...items: TipTapNode[]): TipTapNode => ({
  type: "orderedList",
  content: items,
});

const codeBlock = (language: string, code: string): TipTapNode => ({
  type: "codeBlock",
  attrs: { language },
  content: [t(code)],
});

const doc = (...content: TipTapNode[]): Record<string, unknown> => ({
  type: "doc",
  content,
});

export interface ResumeBlogPostDefinition {
  slug: string;
  title: string;
  summary: string;
  categorySlug: string;
  tagSlugs: string[];
  featured: boolean;
  readingMinutes: number;
  publishedAt: string;
  updatedAt: string;
  bodyJson: Record<string, unknown>;
}

export const RESUME_BLOG_POST_DEFINITIONS: ResumeBlogPostDefinition[] = [
  {
    slug: "wonderai-streaming-react-engine",
    title: "WonderAI 流式解析引擎：跨分片状态机与客户端 ReAct 工具闭环实践",
    summary:
      "拆解在千万级用户 AI 简历编辑器中，如何通过原生 ReadableStream 断行缓冲、跨分片状态机与串行工具队列解决标记撕裂、画布联动与二段 SSE 续写，并抹平 Web、小程序与鸿蒙 NEXT 的多端流式差异。",
    categorySlug: "ai-engineering",
    tagSlugs: ["sse-stream", "react-agent"],
    featured: true,
    readingMinutes: 21,
    publishedAt: "2026-04-12T08:00:00.000Z",
    updatedAt: "2026-12-06T00:00:00.000Z",
    bodyJson: doc(
      h2("业务背景：为什么流式 Agent 不能简单按 chunk 正则替换"),
      p(
        "在超级简历 WonderAI 的对话式简历改写场景中，服务端通过单条 SSE（Server-Sent Events）连接连续吐出三种异构数据流：面向用户阅读的 Markdown 正文、需要驱动客户端执行读写的 ReAct 工具指令（如 ",
        c("CVReader"),
        " / ",
        c("CVEditor"),
        "），以及 10 余种生成式 UI 卡片（岗位匹配诊断卡、简历模块 Diff 确认卡、追问选项卡等）。",
      ),
      p(
        "早期原型如果直接把每个 SSE chunk 当作完整片段做正则替换，在线上高并发与弱网环境下很快会暴露三类难以靠打补丁修复的边界故障：",
      ),
      ul(
        li(
          p(
            b("TCP 分包导致控制标记撕裂："),
            "网络层与 LLM Token 输出边界完全不可控。例如一个自定义卡片或工具起始标记 ",
            c("<<<TOOL_CALL>>>"),
            " 极易被切成 ",
            c("<<<TOOL_"),
            " 与 ",
            c("CALL>>>"),
            " 两个分片，直接做正则替换会把半截协议标记泄露到聊天气泡中，甚至触发 ",
            c("JSON.parse"),
            " 异常中断整轮对话。",
          ),
        ),
        li(
          p(
            b("多端流式能力与 UTF-8 字节边界割裂："),
            "Web 端可以使用 ",
            c("fetch + ReadableStream + TextDecoder({ stream: true })"),
            "，但微信小程序 ",
            c("onChunkReceived"),
            "、App 原生流式插件（Android ",
            c("HttpURLConnection"),
            " / iOS ",
            c("NSURLSessionDataDelegate"),
            "）以及鸿蒙 NEXT 回调的往往是原始 ",
            c("ArrayBuffer"),
            "。中文 UTF-8 占 3 字节、Emoji 占 4 字节，一旦在字节中间截断就会产生 ",
            c("U+FFFD"),
            " 乱码。",
          ),
        ),
        li(
          p(
            b("多工具并发修改引发画布竞态："),
            "模型在同一轮推理中可能连续发出多条改写指令（例如先读取项目经历、再改写两条要点、最后更新技能排序）。若客户端并行执行修改并回写编辑器状态树，极易出现旧快照覆盖新改写、光标跳动与后端落库版本冲突。",
          ),
        ),
      ),
      quote(
        p(
          "核心设计原则：把流式引擎拆成「增量字节解码 → SSE 断行帧拼装 → 跨分片词法状态机 → 客户端串行工具队列」四段单向管道，每一层只守住自己那一层的不变量，绝不把协议边界问题泄漏给 UI 渲染层。",
        ),
      ),

      h2("第一层：断行缓冲 SSE 解析与跨端增量 UTF-8 解码"),
      h3("为什么放弃浏览器原生 EventSource"),
      p(
        "浏览器自带的 ",
        c("EventSource"),
        " 虽然省去了解帧代码，但在生产级 AI 编辑器中存在三个硬伤：第一，仅支持 ",
        c("GET"),
        " 请求，无法在 Body 中携带完整会话上下文、当前选中简历模块与附件摘要；第二，原生规范不支持自定义 ",
        c("Authorization"),
        " 等认证 Header；第三，无法与前端统一的 ",
        c("AbortController"),
        "、重试退避及多端 ",
        c("StreamTransport"),
        " 抽象无缝对齐。因此我们基于原生 ",
        c("fetch"),
        " 的 ",
        c("response.body.getReader()"),
        "（并在 App/小程序/鸿蒙侧对接统一的字节流回调）自行实现解码与帧拼装。",
      ),
      h3("手写 1–4 字节增量 UTF-8 解码与 SSE 断行缓冲"),
      p(
        "下面这段示意代码浓缩了第一层的两个关键设计：一是通过检查 UTF-8 引导字节的高比特位，把尾部未收齐的多字节序列暂存到 ",
        c("pendingBytes"),
        "，确保微信小程序和鸿蒙 NEXT 等不完整支持 ",
        c("TextDecoder({ stream: true })"),
        " 的运行环境也不会出现中文乱码；二是在 SSE 行解析层保留不完整的尾行，并严格按空行（",
        c("\\n\\n"),
        "）边界合并多行 ",
        c("data:"),
        " 载荷。",
      ),
      codeBlock(
        "typescript",
        `// [第一层] 跨端增量 UTF-8 解码器 + SSE 断行帧解析器
// 目标：抹平 Web / 小程序 / 鸿蒙 NEXT 的字节流差异，保证中文与控制行零撕裂

export interface SseFrame {
  event: string;
  data: string;
  id?: string;
}

export class IncrementalUtf8Decoder {
  // 暂存上一个分片尾部不完整的 UTF-8 字节（最多 3 字节）
  private pendingBytes = new Uint8Array(0);

  decode(chunk: Uint8Array, flush = false): string {
    const merged = new Uint8Array(this.pendingBytes.length + chunk.length);
    merged.set(this.pendingBytes, 0);
    merged.set(chunk, this.pendingBytes.length);

    if (flush) {
      this.pendingBytes = new Uint8Array(0);
      return this.decodeCompleteBytes(merged);
    }

    // [标注 1] 从末尾最多回溯 3 个字节，寻找最后一个 UTF-8 起始字节
    // 续字节的二进制形态固定为 10xxxxxx (即 (byte & 0xc0) === 0x80)
    let splitPos = merged.length;
    for (let offset = 1; offset <= 3 && offset <= merged.length; offset += 1) {
      const idx = merged.length - offset;
      const lead = merged[idx];
      if ((lead & 0xc0) === 0x80) {
        continue; // 仍是续字节，继续往前找起始字节
      }
      // 按首字节高比特位判断该字符理论应占字节数（1 / 2 / 3 / 4）
      const expectedLen =
        lead < 0x80 ? 1 : (lead & 0xe0) === 0xc0 ? 2 : (lead & 0xf0) === 0xe0 ? 3 : 4;
      if (merged.length - idx < expectedLen) {
        // 末尾字符字节未收齐：切在此处，把尾巴留给下一个 chunk
        splitPos = idx;
      }
      break;
    }

    this.pendingBytes = merged.slice(splitPos);
    return this.decodeCompleteBytes(merged.subarray(0, splitPos));
  }

  private decodeCompleteBytes(bytes: Uint8Array): string {
    // Web 端优先走原生 TextDecoder；小程序 / 鸿蒙无原生实现时走位运算兜底
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8").decode(bytes);
    }
    let out = "";
    for (let i = 0; i < bytes.length; ) {
      const b0 = bytes[i];
      if (b0 < 0x80) {
        out += String.fromCharCode(b0);
        i += 1;
      } else if ((b0 & 0xe0) === 0xc0) {
        const cp = ((b0 & 0x1f) << 6) | (bytes[i + 1] & 0x3f);
        out += String.fromCharCode(cp);
        i += 2;
      } else if ((b0 & 0xf0) === 0xe0) {
        const cp = ((b0 & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f);
        out += String.fromCharCode(cp);
        i += 3;
      } else {
        // 4 字节 Emoji 需转换为 UTF-16 代理对（Surrogate Pair）
        const cp =
          (((b0 & 0x07) << 18) |
            ((bytes[i + 1] & 0x3f) << 12) |
            ((bytes[i + 2] & 0x3f) << 6) |
            (bytes[i + 3] & 0x3f)) -
          0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
        i += 4;
      }
    }
    return out;
  }
}

export class SseLineParser {
  private lineBuffer = "";
  private currentEvent = "message";
  private currentId: string | undefined;
  private dataLines: string[] = [];

  feed(textChunk: string, onFrame: (frame: SseFrame) => void): void {
    // [标注 2] 统一将 \\r\\n / \\r 归一化，避免代理网关改写换行符导致空行匹配失败
    this.lineBuffer += textChunk.replace(/\\r\\n?/g, "\\n");

    let nlIndex = this.lineBuffer.indexOf("\\n");
    while (nlIndex !== -1) {
      const line = this.lineBuffer.slice(0, nlIndex);
      this.lineBuffer = this.lineBuffer.slice(nlIndex + 1);
      this.consumeLine(line, onFrame);
      nlIndex = this.lineBuffer.indexOf("\\n");
    }
  }

  private consumeLine(line: string, onFrame: (frame: SseFrame) => void): void {
    // 空行代表一个 SSE 事件帧完整结束
    if (line === "") {
      if (this.dataLines.length > 0) {
        onFrame({
          event: this.currentEvent,
          data: this.dataLines.join("\\n"),
          id: this.currentId,
        });
      }
      this.currentEvent = "message";
      this.currentId = undefined;
      this.dataLines = [];
      return;
    }

    // 以冒号开头的是服务端心跳注释（如 :keep-alive），直接忽略
    if (line.startsWith(":")) return;

    const colonIdx = line.indexOf(":");
    const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
    // SSE 规范：冒号后若紧跟单个空格，需剥离这 1 个前导空格
    let value = colonIdx === -1 ? "" : line.slice(colonIdx + 1);
    if (value.startsWith(" ")) value = value.slice(1);

    if (field === "event") this.currentEvent = value;
    else if (field === "id") this.currentId = value;
    else if (field === "data") this.dataLines.push(value);
  }
}`,
      ),
      p(
        "经过第一层后，下游拿到的不再是充满碎片风险的原始字节，而是保证 UTF-8 完整、换行边界清晰的标准化 ",
        c("SseFrame"),
        " 序列。哪怕服务端一次只推送 1 个字节，整条解析管道的行为也完全确定。",
      ),

      h2("第二层：createMarkerStreamTransformer 跨分片状态机"),
      h3("“安全尾巴窗口（Safe Tail Window）”的不变量推导"),
      p(
        "从 SSE 帧中解出模型增量文本后，真正棘手的是正文与结构化协议标记的混排。假设协议约定以 ",
        c("<<<CARD:"),
        " 作为起始标记、",
        c(":CARD>>>"),
        " 作为闭合标记，起始标记长度为 ",
        c("L"),
        "。在 ",
        c("TEXT"),
        " 状态下，如果当前缓冲区 ",
        c("buffer"),
        " 里还没出现完整的 ",
        c("openTag"),
        "，我们该如何决定哪些字符可以立刻推给 Markdown 渲染器以保证低延迟的“打字机手感”？",
      ),
      p(
        "答案是计算一个",
        b("精确前缀滞留长度"),
        "：最保守的做法是始终保留末尾 ",
        c("L - 1"),
        " 个字符；而更精细的做法是只保留 ",
        c("buffer"),
        " 尾部与 ",
        c("openTag"),
        " 头部实际重合的最长前缀长度。这样一来，只要文本末尾不是 ",
        c("<"),
        " 或 ",
        c("<<<"),
        " 这类疑似前缀，滞留长度就是 ",
        c("0"),
        "，普通中文正文可以实现真正的零缓冲即时上屏。",
      ),
      h3("带最大载荷保护与流结束兜底的状态机实现"),
      p(
        "真实生产环境中还必须防备一种极端情况：大模型偶发“幻觉”吐出了起始标记，却忘了输出闭合标记。如果状态机死等闭合标签，不仅后续整段回复会卡住不渲染，缓冲区也会持续膨胀。因此我们在 ",
        c("IN_MARKER"),
        " 状态下引入了 ",
        c("maxMarkerLength"),
        " 熔断上限和 ",
        c("flush()"),
        " 兜底回退机制：",
      ),
      codeBlock(
        "typescript",
        `// [第二层] 跨分片标记切分状态机
// 支持：零延迟普通文本直出、精确前缀安全尾巴、超长未闭合标记自动降级回退

export type StreamToken =
  | { type: "text"; value: string }
  | { type: "marker"; rawPayload: string };

export interface MarkerTransformerOptions {
  openTag: string;
  closeTag: string;
  // 防止模型漏打闭合标记导致缓冲区无限膨胀（例如限制 32 KB）
  maxMarkerLength?: number;
}

/**
 * 计算 buffer 尾部与 openTag 头部的最长重合长度。
 * 例：openTag = "<<<CARD:", buffer = "你好<<<CA" -> 返回 5（仅滞留 "<<<CA"）
 * 例：openTag = "<<<CARD:", buffer = "你好世界"   -> 返回 0（全部立即输出）
 */
function findTrailingPrefixOverlap(buffer: string, openTag: string): number {
  const maxCheck = Math.min(buffer.length, openTag.length - 1);
  for (let len = maxCheck; len >= 1; len -= 1) {
    if (buffer.endsWith(openTag.slice(0, len))) {
      return len;
    }
  }
  return 0;
}

export function createMarkerStreamTransformer({
  openTag,
  closeTag,
  maxMarkerLength = 32_768,
}: MarkerTransformerOptions): TransformStream<string, StreamToken> {
  let buffer = "";
  let state: "TEXT" | "IN_MARKER" = "TEXT";

  return new TransformStream<string, StreamToken>({
    transform(chunk, controller) {
      buffer += chunk;

      while (buffer.length > 0) {
        if (state === "TEXT") {
          const openIdx = buffer.indexOf(openTag);
          if (openIdx === -1) {
            // [标注 1] 未命中完整起始标记：仅扣留与 openTag 前缀重合的尾巴
            const holdLen = findTrailingPrefixOverlap(buffer, openTag);
            const emitLen = buffer.length - holdLen;
            if (emitLen > 0) {
              controller.enqueue({ type: "text", value: buffer.slice(0, emitLen) });
              buffer = buffer.slice(emitLen);
            }
            break;
          }

          // 命中起始标记：先把标记之前的纯文本全部吐出，再切入 IN_MARKER 状态
          if (openIdx > 0) {
            controller.enqueue({ type: "text", value: buffer.slice(0, openIdx) });
          }
          buffer = buffer.slice(openIdx + openTag.length);
          state = "IN_MARKER";
        } else {
          const closeIdx = buffer.indexOf(closeTag);
          if (closeIdx === -1) {
            // [标注 2] 熔断保护：若载荷超过阈值仍未闭合，说明模型输出异常，降级为普通文本
            if (buffer.length > maxMarkerLength) {
              controller.enqueue({ type: "text", value: openTag + buffer });
              buffer = "";
              state = "TEXT";
            }
            break;
          }

          // 完整捕获一个结构化标记块（工具调用或生成式 UI 卡片载荷）
          const rawPayload = buffer.slice(0, closeIdx);
          controller.enqueue({ type: "marker", rawPayload });
          buffer = buffer.slice(closeIdx + closeTag.length);
          state = "TEXT";
        }
      }
    },

    // [标注 3] 流正常结束时必须冲刷残余缓冲，避免最后几个字符被“吞掉”
    flush(controller) {
      if (buffer.length === 0) return;
      const fallbackText = state === "IN_MARKER" ? openTag + buffer : buffer;
      controller.enqueue({ type: "text", value: fallbackText });
      buffer = "";
      state = "TEXT";
    },
  });
}`,
      ),
      p(
        "在单元测试中，我们会拿一段包含正文 + 多个嵌套 JSON 卡片的真实回复样本，故意用 ",
        c("chunkSize = 1, 2, 3, 5, 7"),
        " 甚至随机切片长度喂给状态机，断言所有切法合并后的 ",
        c("text"),
        " 与 ",
        c("marker"),
        " 序列完全一致。只要通过这项属性测试，就从根源上消灭了分片撕裂类线上 Bug。",
      ),

      h2("第三层：客户端串行 ReAct 工具队列与二段 SSE 续写"),
      h3("为什么简历改写工具必须放在客户端串行执行"),
      p(
        "在 WonderAI 中，用户一边在左侧和 AI 对话，一边在右侧实时预览/微调自己的简历画布。部分高交互工具（例如读取当前聚焦模块、对某段工作经历执行局部 Diff 改写并滚动高亮定位）必须与前端编辑器状态树紧密同步，同时又要经过 Django/DRF 后端接口完成字段合法性校验与持久化落库。",
      ),
      p("一轮完整的客户端 ReAct（Reason + Act）闭环包含五个严格有序的阶段："),
      ol(
        li(
          p(
            b("捕获工具意图："),
            "首段 SSE 流解析出 ",
            c("tool_call"),
            " 载荷（包含唯一 ",
            c("toolCallId"),
            "、工具名如 ",
            c("CVReader.getSection"),
            " / ",
            c("CVEditor.patchExperience"),
            " 及结构化参数）。",
          ),
        ),
        li(
          p(
            b("入队串行调度："),
            "所有工具指令推入 ",
            c("SerialToolQueue"),
            "，按 FIFO 顺序逐个执行，杜绝同一轮内多个 ",
            c("CVEditor"),
            " 修改并发竞争同一个简历对象。",
          ),
        ),
        li(
          p(
            b("画布同步与服务端校验落库："),
            "工具执行器先校验目标模块与字段 Schema，调用 Django/DRF 接口完成服务端落库后，再以不可变方式更新本地画布状态并触发高亮过渡动画（若校验失败则自动回滚预览态，不污染画布）。",
          ),
        ),
        li(
          p(
            b("封装结构化观测结果："),
            "将每个工具的执行状态、改动摘要或可读错误封装为 ",
            c("tool_results"),
            " 数组；哪怕单个工具校验报错，也以结构化错误回传给模型，让模型在下一轮自动修正参数重试。",
          ),
        ),
        li(
          p(
            b("触发二段 SSE 续写："),
            "携带本轮 ",
            c("turnId"),
            " 与 ",
            c("tool_results"),
            " 发起下一段 SSE 请求，模型基于最新观测结果继续生成解释文案或交互式卡片，直到服务端返回 ",
            c('finishReason: "stop"'),
            " 或达到安全最大轮次上限。",
          ),
        ),
      ),
      h3("串行工具队列与 ReAct 循环编排实现"),
      codeBlock(
        "typescript",
        `// [第三层] 客户端串行 ReAct 工具队列与二段 SSE 续写编排器

export interface ToolCallIntent {
  toolCallId: string;
  name: "CVReader.getSection" | "CVEditor.patchExperience" | "CVEditor.updateSkills";
  args: Record<string, unknown>;
}

export interface ToolExecutionResult {
  toolCallId: string;
  ok: boolean;
  output?: unknown;
  errorMessage?: string;
}

type ToolHandler = (
  args: Record<string, unknown>,
  signal: AbortSignal,
) => Promise<unknown>;

export class SerialToolQueue {
  // 通过单条 Promise 链保证严格 FIFO 串行，杜绝多条改写指令并发写花画布
  private chain: Promise<void> = Promise.resolve();

  constructor(private readonly registry: Record<string, ToolHandler>) {}

  enqueue(intent: ToolCallIntent, signal: AbortSignal): Promise<ToolExecutionResult> {
    const run = async (): Promise<ToolExecutionResult> => {
      if (signal.aborted) {
        return { toolCallId: intent.toolCallId, ok: false, errorMessage: "User aborted" };
      }

      const handler = this.registry[intent.name];
      if (!handler) {
        // [标注 1] 未知工具不抛未捕获异常，而是回传给模型触发自愈或降级说明
        return {
          toolCallId: intent.toolCallId,
          ok: false,
          errorMessage: \`Unsupported client tool: \${intent.name}\`,
        };
      }

      try {
        const output = await handler(intent.args, signal);
        return { toolCallId: intent.toolCallId, ok: true, output };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Tool execution failed";
        return { toolCallId: intent.toolCallId, ok: false, errorMessage: message };
      }
    };

    // 将当前任务挂到串行链尾，无论成功与否都保持后续队列不断链
    const resultPromise = this.chain.then(run, run);
    this.chain = resultPromise.then(
      () => undefined,
      () => undefined,
    );
    return resultPromise;
  }
}

const MAX_REACT_ROUNDS = 5;

export async function runReActConversationTurn(params: {
  turnId: string;
  initialMessage: string;
  toolQueue: SerialToolQueue;
  signal: AbortSignal;
  openSseRound: (payload: {
    turnId: string;
    message?: string;
    toolResults?: ToolExecutionResult[];
    signal: AbortSignal;
  }) => Promise<{ pendingToolCalls: ToolCallIntent[]; finishReason: string }>;
}): Promise<void> {
  let round = 0;
  let nextToolResults: ToolExecutionResult[] | undefined;

  while (round < MAX_REACT_ROUNDS) {
    if (params.signal.aborted) return;
    round += 1;

    // [标注 2] 第 1 轮发送用户输入；第 2..N 轮携带工具执行观测结果发起二段续写
    const { pendingToolCalls, finishReason } = await params.openSseRound({
      turnId: params.turnId,
      message: round === 1 ? params.initialMessage : undefined,
      toolResults: nextToolResults,
      signal: params.signal,
    });

    if (pendingToolCalls.length === 0 || finishReason === "stop") {
      return;
    }

    // [标注 3] 所有工具按顺序依次入队并等待本轮全部落库同步完成，再统一回传续写
    const settledResults: ToolExecutionResult[] = [];
    for (const intent of pendingToolCalls) {
      const res = await params.toolQueue.enqueue(intent, params.signal);
      settledResults.push(res);
    }
    nextToolResults = settledResults;
  }
}`,
      ),
      p(
        "这里有两个容易被忽略但线上至关重要的护栏：第一是 ",
        c("MAX_REACT_ROUNDS = 5"),
        " 防止模型在参数校验反复失败时陷入无限工具调用死循环；第二是每一轮所有 ",
        c("CVEditor"),
        " 工具都透传了同一份 ",
        c("AbortSignal"),
        "，当用户点击“停止生成”按钮时，不仅立刻断开 SSE HTTP 连接，也会阻止队列里尚未执行的后续改写动作继续改动简历。",
      ),

      h2("多端一致性适配与生成式 UI 卡片体系"),
      p(
        "在完成移动端从 React Native 向 UniApp 3（Vue 3 + TypeScript）迁移后，我们需要让这套 WonderAI 流式引擎在 Web 桌面端、Android、iOS、微信小程序和鸿蒙 NEXT 上呈现一致的体验。核心做法是把平台差异死死压在最底层的 ",
        c("StreamTransport"),
        " 适配器里：",
      ),
      ul(
        li(
          p(
            b("原生流式插件桥接："),
            "Android 端通过 ",
            c("HttpURLConnection"),
            " 边读边回调，iOS 端基于 ",
            c("NSURLSessionDataDelegate"),
            " 封装 ",
            c("DCUniModule"),
            "（",
            c("StreamRequestModule"),
            "），小程序与鸿蒙 NEXT 则启用 ",
            c("enableChunked: true"),
            " 接收 ",
            c("ArrayBuffer"),
            " 后喂给前文的 ",
            c("IncrementalUtf8Decoder"),
            "。",
          ),
        ),
        li(
          p(
            b("10+ 种生成式 UI 卡片注册表："),
            "当第二层状态机吐出 ",
            c("marker"),
            " 载荷时，前端按 ",
            c("cardType"),
            " 路由至对应的轻量组件（如 JD 关键词匹配度卡、简历改写前后 Diff 确认卡、一键应用按钮等）；进入 ",
            c("IN_MARKER"),
            " 阶段时先渲染对应卡片的骨架占位，闭合校验通过后再无缝替换为交互卡片，避免页面高度突变抖动。",
          ),
        ),
        li(
          p(
            b("附件解析直传解耦："),
            "用户上传历史简历 PDF/Word 进行诊断时，通过阿里云 OSS STS 临时凭证直传对象存储，聊天请求仅传递文件 Object Key，既避免大体积文件拖慢应用服务器，也让移动端弱网重传更可控。",
          ),
        ),
      ),

      h2("线上踩坑总结与工程检查清单"),
      ul(
        li(
          p(
            b("反向代理关闭响应缓冲："),
            "Nginx 默认会缓冲上游响应导致 SSE 变成“憋几十秒突然整段弹出”。务必在 SSE 路由配置 ",
            c("proxy_buffering off;"),
            " 并由后端返回 ",
            c("X-Accel-Buffering: no"),
            " 与 ",
            c("Cache-Control: no-cache, no-transform"),
            "。",
          ),
        ),
        li(
          p(
            b("高频 Token 渲染帧合并："),
            "模型推理速度极快时，每个 Token 都触发一次完整的 Markdown AST 重算会造成低端手机掉帧。使用 ",
            c("requestAnimationFrame"),
            "（或 32ms 节流窗口）批量合帧更新渲染态，既不损失流式体感又能把主线程占用压到极低。",
          ),
        ),
        li(
          p(
            b("工具返回结果裁剪："),
            "向服务端回传 ",
            c("CVReader"),
            " 结果时，仅返回当前任务所需的最小字段子集并剥离无用样式元数据，避免长简历 JSON 在多轮 ReAct 续写中快速撑爆上下文窗口。",
          ),
        ),
        li(
          p(
            b("用户主动中断与会话幂等："),
            "用户点击停止或切走会话时立即调用 ",
            c("AbortController.abort()"),
            "，并通过 ",
            c("turnId"),
            " 丢弃迟到的异步回调，防止上一条会话的尾包串台写入当前对话流。",
          ),
        ),
      ),
    ),
  },

  {
    slug: "electron-sqlite-incremental-migration",
    title: "Electron + SQLite3 分层桌面架构与 PRAGMA 增量迁移实践",
    summary:
      "总结 B4fomo 桌面端交易平台在 Electron 主进程落地 IPC 网关、SQLite3 外键级联建模与 PRAGMA table_info 版本化无损升级的工程设计，并拆解高频行情归并、定时调度与优雅停机治理。",
    categorySlug: "desktop-architecture",
    tagSlugs: ["electron", "sqlite3"],
    featured: false,
    readingMinutes: 17,
    publishedAt: "2025-11-18T08:00:00.000Z",
    updatedAt: "2026-12-06T00:00:00.000Z",
    bodyJson: doc(
      h2("背景与痛点：桌面全栈应用的“主进程腐化”与跨版本升级风险"),
      p(
        "在 B4fomo 跨平台 NFT 自动化交易桌面客户端（Electron 19 + Node.js + SQLite3 + React 17 + Redux）中，桌面端早已不只是把网页套个壳，而是一套完整的本地全栈运行环境：渲染进程负责多标签交易视图与策略配置，主进程则承担本地 SQLite3 持久化、Firestore 实时行情监听、Seaport 批量出价、",
        c("node-schedule"),
        " 定时批量 Mint 以及 ",
        c("BrowserView"),
        " 扩展容器管控。",
      ),
      p("随着客户端持续高频迭代，桌面全栈架构最容易踩中两个致命痛点："),
      ul(
        li(
          p(
            b("主进程快速退化为意大利面代码："),
            "如果在 ",
            c("ipcMain.handle"),
            " 回调里直接混写参数解析、SQL 字符串拼接、链上签名与窗口控制，一旦业务突破十几个模块，权限边界、错误码规范和单元测试都会全面失守。",
          ),
        ),
        li(
          p(
            b("用户本机数据库的跳跃式跨版本升级："),
            "与云端服务“所有人同步升级”不同，桌面用户的 SQLite 文件散落在各自的 macOS / Windows 磁盘中。有用户会通过 ",
            c("electron-updater"),
            " 从 ",
            c("v1.1"),
            " 直接跨版本升级到 ",
            c("v1.5"),
            "，也可能在升级迁移中途意外断电或强退。任何非幂等的 ",
            c("ALTER TABLE"),
            " 都会直接导致用户再也打不开客户端，甚至损坏本地策略与历史交易记录。",
          ),
        ),
      ),
      quote(
        p(
          "桌面端没有“运维 SSH 上服务器手工修库”的机会。主进程必须像正规后端服务一样严守分层边界，而每一次本地 SQLite Schema 变更都必须做到：备份先行、结构自省、幂等可重入、事务原子提交。",
        ),
      ),

      h2("主进程四层架构：IPC 网关 → Actions 路由 → Controller → SQLite DAO"),
      h3("最小权限 Preload 桥接与单一受控入口"),
      p(
        "所有业务窗口强制开启 ",
        c("contextIsolation: true"),
        "、关闭 ",
        c("nodeIntegration"),
        "，渲染进程严禁直接访问 ",
        c("fs"),
        "、",
        c("sqlite3"),
        " 或本地钱包密钥材料。Preload 脚本只通过 ",
        c("contextBridge.exposeInMainWorld"),
        " 暴露一个统一的 ",
        c("dispatch(action, payload)"),
        " 通道，所有跨进程请求都必须经过主进程 IPC 网关统一鉴权、参数校验、日志追踪与异常收敛。",
      ),
      h3("四层职责边界与统一错误信封实现"),
      codeBlock(
        "typescript",
        `// [架构层] Electron 主进程 IPC 网关 -> Actions 路由 -> Controller -> DAO
import { ipcMain, type IpcMainInvokeEvent } from "electron";
import { randomUUID } from "node:crypto";

export type IpcResponse<T> =
  | { ok: true; requestId: string; data: T }
  | { ok: false; requestId: string; code: string; message: string };

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ActionContext {
  requestId: string;
  senderUrl: string;
}

type ActionHandler<TPayload = unknown, TResult = unknown> = (
  payload: TPayload,
  ctx: ActionContext,
) => Promise<TResult>;

export function registerIpcGateway(
  actions: Record<string, ActionHandler>,
  allowedOrigins: Set<string>,
): void {
  // [标注 1] 收敛为单一受控 IPC 入口，避免数十个零散通道难以统一审计与限流
  ipcMain.handle(
    "b4fomo:dispatch",
    async (
      event: IpcMainInvokeEvent,
      action: string,
      payload: unknown,
    ): Promise<IpcResponse<unknown>> => {
      const requestId = randomUUID();
      const senderUrl = event.senderFrame?.url ?? "";

      try {
        // [标注 2] 严格校验发起请求的 Frame 来源，防止第三方网页或子 iframe 越权调用本地能力
        const origin = senderUrl ? new URL(senderUrl).origin : "";
        if (!allowedOrigins.has(origin)) {
          throw new AppError("FORBIDDEN_ORIGIN", "Untrusted renderer frame.");
        }

        const handler = actions[action];
        if (!handler) {
          throw new AppError("UNKNOWN_ACTION", \`Action not registered: \${action}\`);
        }

        const data = await handler(payload, { requestId, senderUrl });
        return { ok: true, requestId, data };
      } catch (err) {
        // [标注 3] 内部 SQLite 错误与本地绝对路径仅落主进程日志，绝不原样回传渲染层
        if (err instanceof AppError) {
          return { ok: false, requestId, code: err.code, message: err.message };
        }
        console.error(\`[IPC:\${requestId}] Unhandled error on \${action}:\`, err);
        return {
          ok: false,
          requestId,
          code: "INTERNAL_ERROR",
          message: "本地服务执行失败，请查看运行日志。",
        };
      }
    },
  );
}

// Controller 层只编排业务规则，不直接写原生 SQL；DAO 层只做参数化读写
export function createRobotActions(deps: {
  robotDao: {
    findById: (id: number) => Promise<{ id: number; status: string } | undefined>;
    updateStatus: (id: number, status: "running" | "paused") => Promise<void>;
  };
  scheduler: { startRobot: (id: number) => Promise<void>; stopRobot: (id: number) => void };
}): Record<string, ActionHandler> {
  return {
    "robot:toggle": async (rawPayload) => {
      const { robotId, enabled } = rawPayload as { robotId: number; enabled: boolean };
      if (!Number.isInteger(robotId) || typeof enabled !== "boolean") {
        throw new AppError("INVALID_PARAMS", "robotId 与 enabled 参数格式无效。");
      }

      const robot = await deps.robotDao.findById(robotId);
      if (!robot) {
        throw new AppError("NOT_FOUND", "目标自动化策略不存在。");
      }

      if (enabled) {
        await deps.scheduler.startRobot(robotId);
        await deps.robotDao.updateStatus(robotId, "running");
      } else {
        deps.scheduler.stopRobot(robotId);
        await deps.robotDao.updateStatus(robotId, "paused");
      }
      return { robotId, status: enabled ? "running" : "paused" };
    },
  };
}`,
      ),
      p(
        "通过这一层解耦，Actions、Controller 与 DAO 全部脱离了 Electron GUI 依赖，可以直接在 Node.js 环境下配合内存型 ",
        c(":memory:"),
        " SQLite 实例跑完自动化集成测试，大幅降低了桌面端回归成本。",
      ),

      h2("SQLite3 本地持久化：外键级联建模与连接初始化陷阱"),
      h3("两个最容易忽略的 SQLite 默认行为"),
      ul(
        li(
          p(
            b("外键约束默认是关闭的："),
            "SQLite 为了向后兼容，每个新打开的数据库连接默认 ",
            c("PRAGMA foreign_keys = OFF"),
            "。这意味着即使建表语句写了 ",
            c("REFERENCES collections(id) ON DELETE CASCADE"),
            "，不显式开启该开关就不会做任何约束检查，也永远不会触发级联删除。",
          ),
        ),
        li(
          p(
            b("并发读写与 SQLITE_BUSY："),
            "桌面端同时存在 React 界面查询、Firestore 行情写入和 ",
            c("node-schedule"),
            " 定时写库。默认回滚日志模式下写锁会阻塞读操作，必须开启 ",
            c("WAL"),
            "（Write-Ahead Logging）模式并设置合理的 ",
            c("busy_timeout"),
            "。",
          ),
        ),
      ),
      h3("四张核心业务表的外键级联 Schema 设计"),
      p(
        "围绕 B4fomo 的核心资产与任务域，我们设计了 ",
        c("collections"),
        "、",
        c("robots"),
        "、",
        c("nfts"),
        "、",
        c("mint_records"),
        " 四张外键关联表，并在连接初始化时强制固化 PRAGMA 基线：",
      ),
      codeBlock(
        "sql",
        `-- [初始化基线] 每次打开本地 SQLite 连接后必须立即执行
PRAGMA journal_mode = WAL;          -- 允许并发读与单写共存，显著降低 UI 查询卡顿
PRAGMA foreign_keys = ON;           -- 显式启用外键校验与 ON DELETE 级联动作
PRAGMA synchronous = NORMAL;        -- WAL 模式下兼顾落盘可靠性与高频写入吞吐
PRAGMA busy_timeout = 5000;         -- 并发写冲突时最多退避等待 5 秒而非立刻抛 SQLITE_BUSY

-- 1. 藏品集合主表
CREATE TABLE IF NOT EXISTS collections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_address TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  floor_price_wei TEXT DEFAULT '0',
  updated_at INTEGER NOT NULL
);

-- 2. 自动化策略机器人表（集合删除时级联清理其关联策略）
CREATE TABLE IF NOT EXISTS robots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  collection_id INTEGER NOT NULL,
  strategy_type TEXT NOT NULL CHECK (strategy_type IN ('snipe', 'bid', 'relist', 'mint')),
  status TEXT NOT NULL DEFAULT 'paused',
  max_price_wei TEXT NOT NULL,
  cron_expr TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE
);

-- 3. 藏品 Token 快照表（唯一约束防止重复抓取同一 Token）
CREATE TABLE IF NOT EXISTS nfts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  collection_id INTEGER NOT NULL,
  token_id TEXT NOT NULL,
  rarity_rank INTEGER,
  last_listing_wei TEXT,
  updated_at INTEGER NOT NULL,
  UNIQUE (collection_id, token_id),
  FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE
);

-- 4. 批量 Mint 与交易执行审计记录
-- 注意：robot 被删除时使用 ON DELETE SET NULL 而非 CASCADE，保留链上已发生的交易凭证可追溯
CREATE TABLE IF NOT EXISTS mint_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  robot_id INTEGER,
  wallet_address TEXT NOT NULL,
  tx_hash TEXT NOT NULL UNIQUE,
  gas_used_wei TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'failed')),
  created_at INTEGER NOT NULL,
  FOREIGN KEY (robot_id) REFERENCES robots(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_robots_collection_status ON robots(collection_id, status);
CREATE INDEX IF NOT EXISTS idx_mint_records_wallet_created ON mint_records(wallet_address, created_at DESC);`,
      ),
      p(
        "留意第 4 张表 ",
        c("mint_records"),
        " 的外键策略差异：策略配置（",
        c("robots"),
        "）依附于集合存在，适合 ",
        c("ON DELETE CASCADE"),
        "；而已经上链广播的 ",
        c("mint_records"),
        " 属于用户资产审计历史，因此采用 ",
        c("ON DELETE SET NULL"),
        "，即使用户删掉了机器人配置，历史交易哈希与 Gas 消耗记录也不会跟着消失。",
      ),

      h2("基于 PRAGMA table_info 的自省增量迁移引擎"),
      h3("为什么需要“版本账本 + 结构自省 + 备份先行”三道防线"),
      p(
        "如果只依赖一个简单的版本号开关直接执行 ",
        c("ALTER TABLE robots ADD COLUMN gas_multiplier REAL"),
        "，一旦遇到以下任何一种桌面现场都会立刻崩溃：历史早期版本曾手工建过该列、用户从云同步或旧备份拷回了半迁移文件、或上一次迁移在更新版本号前进程被系统强杀。",
      ),
      p(
        "我们的方案是把",
        b("启动前快照备份"),
        "、",
        b("PRAGMA user_version 顺序版本控制"),
        "与 ",
        b("PRAGMA table_info 结构自省"),
        "结合起来：每一步迁移在修改列之前先查表元信息，确认目标列尚不存在再执行，并包裹在 ",
        c("BEGIN IMMEDIATE"),
        " 排他事务中，确保跨多版本跳跃升级与重复启动都 100% 幂等。",
      ),
      h3("事务化、可自省的本地增量迁移实现"),
      codeBlock(
        "typescript",
        `// [迁移层] 备份先行 + PRAGMA table_info 自省 + BEGIN IMMEDIATE 原子迁移
import { copyFile, mkdir, readdir, unlink } from "node:fs/promises";
import path from "node:path";

export interface SQLiteExecutor {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  exec(sql: string): Promise<void>;
}

interface TableColumnInfo {
  cid: number;
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

const SAFE_IDENT_RE = /^[a-z_][a-z0-9_]*$/;

function assertSafeIdentifier(ident: string, label: string): void {
  if (!SAFE_IDENT_RE.test(ident)) {
    throw new Error(\`Invalid SQLite \${label}: \${ident}\`);
  }
}

/**
 * [标注 1] 幂等加列：通过 PRAGMA table_info 自省真实表结构，彻底消除 duplicate column 报错
 */
export async function ensureColumnExists(
  db: SQLiteExecutor,
  table: string,
  column: string,
  columnDef: string,
): Promise<boolean> {
  assertSafeIdentifier(table, "table name");
  assertSafeIdentifier(column, "column name");

  const columns = await db.all<TableColumnInfo>(\`PRAGMA table_info(\${table})\`);
  if (columns.some((col) => col.name === column)) {
    return false; // 列已存在，安全跳过
  }

  await db.exec(\`ALTER TABLE \${table} ADD COLUMN \${column} \${columnDef}\`);
  return true;
}

interface MigrationStep {
  version: number;
  name: string;
  up: (db: SQLiteExecutor) => Promise<void>;
}

const MIGRATIONS: MigrationStep[] = [
  {
    version: 1,
    name: "add_robot_gas_and_slippage",
    up: async (db) => {
      await ensureColumnExists(db, "robots", "max_priority_fee_gwei", "REAL NOT NULL DEFAULT 1.5");
      await ensureColumnExists(db, "robots", "auto_relist", "INTEGER NOT NULL DEFAULT 0");
    },
  },
  {
    version: 2,
    name: "add_mint_nonce_and_error_reason",
    up: async (db) => {
      await ensureColumnExists(db, "mint_records", "nonce", "INTEGER");
      await ensureColumnExists(db, "mint_records", "error_reason", "TEXT");
      await db.exec(
        "CREATE INDEX IF NOT EXISTS idx_mint_records_status ON mint_records(status, created_at DESC)",
      );
    },
  },
];

async function createPreMigrationBackup(dbPath: string, backupDir: string): Promise<string> {
  await mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const target = path.join(backupDir, \`b4fomo-\${stamp}.sqlite.bak\`);
  await copyFile(dbPath, target);

  // 仅保留最近 5 份升级快照，防止长期占用用户磁盘空间
  const entries = (await readdir(backupDir))
    .filter((f) => f.endsWith(".sqlite.bak"))
    .sort()
    .reverse();
  for (const stale of entries.slice(5)) {
    await unlink(path.join(backupDir, stale)).catch(() => undefined);
  }
  return target;
}

export async function runDesktopMigrations(
  db: SQLiteExecutor,
  dbPath: string,
  backupDir: string,
): Promise<{ fromVersion: number; toVersion: number; applied: string[] }> {
  const row = await db.get<{ user_version: number }>("PRAGMA user_version");
  const currentVersion = row?.user_version ?? 0;
  const pending = MIGRATIONS.filter((m) => m.version > currentVersion).sort(
    (a, b) => a.version - b.version,
  );

  if (pending.length === 0) {
    return { fromVersion: currentVersion, toVersion: currentVersion, applied: [] };
  }

  // [标注 2] 有待执行迁移时先落物理快照，确保最坏情况也可无损回退
  const backupFile = await createPreMigrationBackup(dbPath, backupDir);
  const applied: string[] = [];

  for (const step of pending) {
    // [标注 3] 使用 BEGIN IMMEDIATE 立刻获取保留写锁，避免并发窗口同时触发迁移
    await db.exec("BEGIN IMMEDIATE");
    try {
      await step.up(db);
      await db.exec(\`PRAGMA user_version = \${step.version}\`);
      await db.exec("COMMIT");
      applied.push(\`v\${step.version}:\${step.name}\`);
    } catch (err) {
      await db.exec("ROLLBACK").catch(() => undefined);
      throw new Error(
        \`Migration v\${step.version} (\${step.name}) failed; backup saved at \${backupFile}: \${
          err instanceof Error ? err.message : String(err)
        }\`,
      );
    }
  }

  // [标注 4] 全部迁移完成后做一次外键完整性抽检，及早发现历史脏引用
  const violations = await db.all("PRAGMA foreign_key_check");
  if (violations.length > 0) {
    throw new Error(\`SQLite foreign_key_check detected \${violations.length} violation(s).\`);
  }

  return {
    fromVersion: currentVersion,
    toVersion: pending[pending.length - 1].version,
    applied,
  };
}`,
      ),
      p(
        "需要注意的是，SQLite 原生 ",
        c("ALTER TABLE ADD COLUMN"),
        " 只能追加可空列或带常量 ",
        c("DEFAULT"),
        " 的列；若未来涉及修改列类型或删除历史约束，应遵循 SQLite 官方 12 步建新表拷贝重命名流程：在事务内建临时表 ",
        c("robots_new"),
        " → 迁移数据 → 删旧表并 ",
        c("RENAME"),
        " → 重建索引，最后再执行 ",
        c("PRAGMA foreign_key_check"),
        " 验证无孤儿记录。",
      ),

      h2("高频行情归并与自动化任务的并发治理"),
      p(
        "在自动扫货与重挂场景中，Firebase Firestore 推送的挂单事件往往在几秒内密集抖动（同一 Token 频繁改价或撤单重挂）。如果每收到一条事件就直接发起 Seaport 交易签名，会造成重复发单、Nonce 冲突与白白消耗 Gas。为此我们在主进程引入了「5 秒时间窗去重归并 + 按资产粒度互斥锁」：",
      ),
      codeBlock(
        "typescript",
        `// [调度层] 5 秒窗口行情去重归并 + 按资产维度的防重入执行锁
export interface ListingEvent {
  contract: string;
  tokenId: string;
  priceWei: bigint;
  orderHash: string;
  observedAt: number;
}

export class DebouncedOrderAggregator {
  private readonly pending = new Map<string, ListingEvent>();
  private readonly timers = new Map<string, NodeJS.Timeout>();
  // 记录正在广播签名中的资产键，防止上一笔交易未结算时重复出价
  private readonly inFlightKeys = new Set<string>();

  constructor(
    private readonly windowMs: number,
    private readonly onDispatch: (event: ListingEvent) => Promise<void>,
  ) {}

  ingest(event: ListingEvent): void {
    const key = \`\${event.contract.toLowerCase()}:\${event.tokenId}\`;
    const prev = this.pending.get(key);

    // [标注 1] 同一 5 秒窗口内只保留最低报价（价格相同时保留最新事件）
    if (!prev || event.priceWei <= prev.priceWei) {
      this.pending.set(key, event);
    }

    if (this.timers.has(key)) return;
    const timer = setTimeout(() => {
      this.timers.delete(key);
      void this.flushKey(key);
    }, this.windowMs);
    this.timers.set(key, timer);
  }

  private async flushKey(key: string): Promise<void> {
    if (this.inFlightKeys.has(key)) {
      // 若当前资产已有在途交易，顺延一个窗口再检查最新行情
      const retry = setTimeout(() => void this.flushKey(key), this.windowMs);
      this.timers.set(key, retry);
      return;
    }

    const latest = this.pending.get(key);
    if (!latest) return;
    this.pending.delete(key);

    this.inFlightKeys.add(key);
    try {
      await this.onDispatch(latest);
    } finally {
      this.inFlightKeys.delete(key);
    }
  }

  // [标注 2] Electron 应用退出或自动更新前清空全部定时器，避免悬空回调访问已关闭数据库
  dispose(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this.pending.clear();
  }
}`,
      ),

      h2("实战排坑与跨平台交付清单"),
      ul(
        li(
          p(
            b("优雅停机与 WAL Checkpoint："),
            "监听 Electron ",
            c("app.on('before-quit')"),
            " 时，严格按「停止新行情摄入 → 取消全部 ",
            c("node-schedule"),
            " 定时句柄 → 等待在途数据库事务提交 → 执行 ",
            c("PRAGMA wal_checkpoint(TRUNCATE)"),
            " 并关闭连接」顺序退出，避免强杀留下残缺的 ",
            c("-wal"),
            " / ",
            c("-shm"),
            " 文件。",
          ),
        ),
        li(
          p(
            b("原生模块 ABI 对齐："),
            c("sqlite3"),
            " 属于 Node 原生 C++ Addon，Electron 内置 V8 ABI 与本机 Node 版本常不一致。打包流水线必须绑定与目标 Electron 版本匹配的 ",
            c("electron-rebuild"),
            "，并在 macOS（arm64 / x64）与 Windows CI 矩阵上分别验证冷启动建库与迁移。",
          ),
        ),
        li(
          p(
            b("内嵌扩展与协议安全闭环："),
            "桌面端通过 ",
            c("BrowserView"),
            " 承载多标签壳并手写 CRX3 Protobuf 头部解析器加载内嵌 MetaMask；同时使用外部钱包签名 + 公钥恢复 + 5 分钟有效期防重放登录及自定义协议唤起桌面客户端，避免敏感私钥暴露在普通网页上下文。",
          ),
        ),
        li(
          p(
            b("自动更新前暂停在途策略："),
            "当 ",
            c("electron-updater"),
            " 下载完新包准备重启安装时，先向主进程调度器发出停机信号暂停定时 Mint 与自动扫货，待状态落库后再触发 ",
            c("quitAndInstall()"),
            "。",
          ),
        ),
      ),
    ),
  },

  {
    slug: "bitcoin-multi-wallet-signature-verification",
    title: "比特币多钱包统一鉴权：ECDSA 公钥恢复与 Taproot P2TR 验签微服务设计",
    summary:
      "复盘 Ordz Games 独立 Express 密码学验签微服务，拆解如何兼容 UniSat、Xverse、OKX 等六大比特币钱包的签名协议差异，完成 Compact ECDSA 公钥恢复、Taproot P2TR 地址派生校验与防重放登录闭环。",
    categorySlug: "security-crypto",
    tagSlugs: ["bitcoin"],
    featured: false,
    readingMinutes: 15,
    publishedAt: "2025-07-08T08:00:00.000Z",
    updatedAt: "2026-12-06T00:00:00.000Z",
    bodyJson: doc(
      h2("为什么比特币生态的登录验签比 EVM 复杂得多"),
      p(
        "在以太坊 EVM 生态中，钱包登录几乎已经事实统一：前端调用 ",
        c("personal_sign"),
        "（EIP-191），后端用 ",
        c("ethers.verifyMessage(message, signature)"),
        " 一步即可从签名恢复出 ",
        c("0x"),
        " 地址并直接比对。但在比特币 Ordinals 链游生态（Ordz Games / BitBoy Games）中，现实环境要复杂得多：",
      ),
      ul(
        li(
          p(
            b("多钱包生态高度分散："),
            "玩家同时使用 UniSat、Xverse、OKX、Gate、Bitget 与 Leather 六大主流钱包，各家注入对象的命名空间、回调结构、甚至对同一笔待签消息的底层签名算法都不完全一致。",
          ),
        ),
        li(
          p(
            b("四代地址编码并存："),
            "线上同时存在 Legacy（",
            c("1..."),
            "，P2PKH）、Nested SegWit（",
            c("3..."),
            "，P2SH-P2WPKH）、Native SegWit（",
            c("bc1q..."),
            "，P2WPKH）以及 Ordinals 铭文主力使用的 Taproot（",
            c("bc1p..."),
            "，P2TR）。",
          ),
        ),
        li(
          p(
            b("签名格式与地址绑定割裂："),
            "不少比特币钱包对 Taproot 地址的 ",
            c("signMessage"),
            " 仍默认回退输出 65 字节 Compact ECDSA 签名，而非纯 BIP-322；如果后端只校验“签名确实由某个公钥签出”，却没有进一步验证“这个公钥能否派生出用户声称的 ",
            c("bc1p..."),
            " 地址”，攻击者就能用自己的私钥签名并谎报他人地址完成冒用登录。",
          ),
        ),
      ),
      quote(
        p(
          "安全边界设计：将密码学校验从主业务后端解耦为独立、无状态、仅限内网通信的 Express 验签微服务，把登录鉴权拆成两个不可跳过的原子断言——「/verify-signature 证明签名属于该公钥」+「/verify-address 证明该公钥唯一派生出该地址」。",
        ),
      ),

      h2("整体安全架构与防重放登录闭环"),
      p("一次完整的比特币多钱包登录认证分为 5 个严格衔接的环节："),
      ol(
        li(
          p(
            b("前端统一钱包适配器："),
            "封装 ",
            c("BitcoinWalletAdapter"),
            " 抹平 UniSat、Xverse、OKX、Gate、Bitget、Leather 六大钱包 SDK 差异，统一提取当前会话的 ",
            c("address"),
            " 与 ",
            c("publicKey"),
            "（特别注意 Xverse 会同时返回 Payment 地址与 Ordinals 地址，必须按业务用途精准对应其公钥）。",
          ),
        ),
        li(
          p(
            b("加盐混淆防重放挑战："),
            "业务服务端下发带有效期的随机挑战串，前端结合会话上下文构造加盐混淆 ",
            c("nonce_token"),
            " 拼装可读待签消息（内嵌域名、用途与时间戳，防止跨站钓鱼复用），唤起钱包签名。",
          ),
        ),
        li(
          p(
            b("一次性 Nonce 原子消费："),
            "业务后端收到登录请求后，先校验 ",
            c("nonce_token"),
            " 是否未过期且未被使用，并以原子操作标记已消费（如 Redis ",
            c("GETDEL"),
            " 或数据库 ",
            c("DELETE ... RETURNING"),
            "），从根源上阻断签名重放攻击。",
          ),
        ),
        li(
          p(
            b("内网调用独立验签微服务："),
            "业务后端通过 Docker 内部私有网络串联调用 Express 验签微服务的 ",
            c("POST /verify-signature"),
            " 与 ",
            c("POST /verify-address"),
            "；两项同时返回 ",
            c("valid: true"),
            " 才认定密码学身份成立。",
          ),
        ),
        li(
          p(
            b("真实 IP 审计与会话签发："),
            "基于可信代理链解析并记录真实客户端 IP 与钱包类型审计日志，随后签发业务 JWT（并在 PvP 对战入场等高风险操作上复用同一套签名校验能力）。",
          ),
        ),
      ),

      h2("核心机制一：/verify-signature —— Compact ECDSA 公钥恢复与多钱包兼容"),
      h3("65 字节比特币 Compact 签名与双 SHA-256 域隔离"),
      p(
        "比特币传统消息签名并不会直接对原文做 ECDSA，而是先拼接固定域前缀 ",
        c("\\x18Bitcoin Signed Message:\\n"),
        " 与消息长度的 VarInt 编码，再做两次 SHA-256 哈希。这一设计保证了合法的消息签名永远无法被伪装成一笔合法的比特币链上交易签名。",
      ),
      p(
        "签出的 65 字节 Compact 签名（Base64 编码后通常为 88 字符）由三部分构成：第 1 字节为恢复头标志 ",
        c("header"),
        "（编码了 ",
        c("recoveryId"),
        "、公钥压缩状态与 SegWit 标志），随后分别是 32 字节的 ",
        c("r"),
        " 与 32 字节的 ",
        c("s"),
        "。凭借 ",
        c("(header, r, s)"),
        " 与消息哈希，服务端可以直接从椭圆曲线恢复出签名者公钥，并与请求体提交的 ",
        c("publicKey"),
        " 做恒定时间字节比对。",
      ),
      h3("兼容 UniSat 与 Xverse 的双路径验签实现"),
      codeBlock(
        "typescript",
        `// [核心一] /verify-signature：bitcore-lib 公钥恢复 + bitcoinjs-message 兼容校验
import { timingSafeEqual } from "node:crypto";
import bitcore from "bitcore-lib";
import bitcoinMessage from "bitcoinjs-message";

export interface VerifySignatureInput {
  message: string;
  signature: string; // Base64 编码的 65 字节 Compact ECDSA 签名
  address: string;
  publicKey: string; // 33 字节压缩公钥 Hex（66 字符）
  walletType?: "unisat" | "xverse" | "okx" | "gate" | "bitget" | "leather";
}

function safeHexEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex.toLowerCase(), "hex");
  const b = Buffer.from(bHex.toLowerCase(), "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * 路径 A：Compact ECDSA 公钥恢复比对（覆盖 UniSat / OKX / Bitget 等 Taproot ECDSA 签名）
 */
function verifyViaPublicKeyRecovery(
  message: string,
  signatureBase64: string,
  expectedPubKeyHex: string,
): boolean {
  const sigBuf = Buffer.from(signatureBase64, "base64");
  // [标注 1] 严格拦截非 65 字节畸形载荷，防止异常输入消耗过多 CPU
  if (sigBuf.length !== 65) return false;

  const signature = bitcore.crypto.Signature.fromCompact(sigBuf);
  const msgHash = new bitcore.Message(message).magicHash();

  // [标注 2] 通过 ECDSA 实例从 (magicHash, compactSignature) 反向恢复签名公钥
  const ecdsa = new bitcore.crypto.ECDSA();
  ecdsa.hashbuf = msgHash;
  ecdsa.sig = signature;
  const recoveredPubKey = ecdsa.toPublicKey();

  // 统一归一化为压缩公钥 Hex 再用 timingSafeEqual 比对
  const recoveredHex = recoveredPubKey.toBuffer().toString("hex");
  return safeHexEqual(recoveredHex, expectedPubKeyHex);
}

/**
 * 路径 B：bitcoinjs-message 兼容校验（覆盖 Xverse Nested/Native SegWit 等历史格式）
 */
function verifyViaBitcoinJsMessage(
  message: string,
  address: string,
  signatureBase64: string,
): boolean {
  try {
    // 第 5 个参数 checkSegwitAlways = true 允许校验 P2SH-P2WPKH / P2WPKH 变体头字节
    return bitcoinMessage.verify(message, address, signatureBase64, undefined, true);
  } catch {
    return false;
  }
}

export function verifyBitcoinSignature(input: VerifySignatureInput): {
  valid: boolean;
  strategy: "ecdsa-pubkey-recovery" | "bitcoinjs-message" | "none";
} {
  // [标注 3] 优先执行严格公钥恢复校验；失败后仅对非 P2TR 地址回退至 bitcoinjs-message
  if (verifyViaPublicKeyRecovery(input.message, input.signature, input.publicKey)) {
    return { valid: true, strategy: "ecdsa-pubkey-recovery" };
  }

  const isTaproot = input.address.startsWith("bc1p") || input.address.startsWith("tb1p");
  if (!isTaproot && verifyViaBitcoinJsMessage(input.message, input.address, input.signature)) {
    return { valid: true, strategy: "bitcoinjs-message" };
  }

  return { valid: false, strategy: "none" };
}`,
      ),
      p(
        "请留意 ",
        b("标注 3"),
        " 的防御纵深：当用户使用 Taproot（",
        c("bc1p..."),
        "）地址登录时，路径 A 证明了“签名确实出自 ",
        c("input.publicKey"),
        " 对应的私钥”；紧接着必须再经过 ",
        c("/verify-address"),
        " 证明“",
        c("input.publicKey"),
        " 派生出来的唯一 Taproot 地址就是 ",
        c("input.address"),
        "”。两者合起来才构成不可伪造的身份绑定。",
      ),

      h2("核心机制二：/verify-address —— Taproot P2TR 地址派生校验"),
      h3("从 33 字节压缩公钥到 bc1p... Taproot 地址的三步变换"),
      p(
        "很多开发者第一次对接 Taproot 时容易直接把钱包返回的 33 字节压缩公钥传给 ",
        c("bitcoin.payments.p2tr"),
        "，结果直接抛出长度异常。依据 BIP-340 / BIP-341 / BIP-86 规范，标准单签 Taproot（key-path spend）地址派生必须经历三个步骤：",
      ),
      ol(
        li(
          p(
            b("剥离奇偶前缀提取 x-only 内部公钥："),
            "33 字节压缩公钥首字节是 ",
            c("0x02"),
            " 或 ",
            c("0x03"),
            "，BIP-340 约定隐式取偶 Y 坐标，因此需切片 ",
            c("pubKey.subarray(1, 33)"),
            " 得到 32 字节的 ",
            c("internalPubkey"),
            "。",
          ),
        ),
        li(
          p(
            b("应用 BIP-86 TapTweak 调整："),
            "不能直接编码裸内部公钥，必须通过 ",
            c("tiny-secp256k1"),
            " 计算 ",
            c('Q = P + tagged_hash("TapTweak", P) * G'),
            "，以防攻击者在未承诺脚本树时伪造隐藏脚本路径。",
          ),
        ),
        li(
          p(
            b("Bech32m 编码输出地址："),
            "将调整后的 32 字节输出公钥按见证版本 ",
            c("1"),
            "（主网 HRP 为 ",
            c("bc"),
            "）进行 Bech32m 编码，最终得到以 ",
            c("bc1p"),
            " 开头的 62 位 Taproot 地址。",
          ),
        ),
      ),
      h3("基于 bitcoinjs-lib + tiny-secp256k1 的全地址类型派生校验代码"),
      codeBlock(
        "typescript",
        `// [核心二] /verify-address：由公钥严格重派生地址并与声称地址恒定时间比对
import { timingSafeEqual } from "node:crypto";
import * as bitcoin from "bitcoinjs-lib";
import * as ecc from "tiny-secp256k1";

// [标注 1] bitcoinjs-lib v6+ 要求显式注入底层椭圆曲线库（执行 TapTweak 点乘必需）
bitcoin.initEccLib(ecc);

export type SupportedAddressType = "p2tr" | "p2wpkh" | "p2sh-p2wpkh" | "p2pkh";

function toXOnly(pubKey: Buffer): Buffer {
  // 32 字节已是 x-only；33 字节压缩公钥剥离首字节 0x02/0x03 奇偶标志
  if (pubKey.length === 32) return pubKey;
  if (pubKey.length === 33 && (pubKey[0] === 0x02 || pubKey[0] === 0x03)) {
    return pubKey.subarray(1, 33);
  }
  throw new Error("Unsupported Bitcoin public key length or prefix.");
}

function safeAsciiEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function verifyDerivedBitcoinAddress(params: {
  publicKeyHex: string;
  claimedAddress: string;
  networkName?: "mainnet" | "testnet";
}): { valid: boolean; addressType: SupportedAddressType | null; derivedAddress?: string } {
  const network =
    params.networkName === "testnet" ? bitcoin.networks.testnet : bitcoin.networks.bitcoin;

  if (!/^[0-9a-fA-F]{64,66}$/.test(params.publicKeyHex)) {
    return { valid: false, addressType: null };
  }

  const pubKeyBuf = Buffer.from(params.publicKeyHex, "hex");
  const claimed = params.claimedAddress.trim();

  // [标注 2] 严格按目标网络与地址前缀路由对应派生算法，拒绝跨网络（主网/测试网）混用
  const isBech32Main = network === bitcoin.networks.bitcoin;
  const taprootPrefix = isBech32Main ? "bc1p" : "tb1p";
  const segwitPrefix = isBech32Main ? "bc1q" : "tb1q";

  let derivedAddress: string | undefined;
  let addressType: SupportedAddressType | null = null;

  if (claimed.toLowerCase().startsWith(taprootPrefix)) {
    addressType = "p2tr";
    const internalPubkey = toXOnly(pubKeyBuf);
    // bitcoin.payments.p2tr 内部会自动完成 BIP-86 TapTweak 与 Bech32m 编码
    derivedAddress = bitcoin.payments.p2tr({ internalPubkey, network }).address;
  } else if (claimed.toLowerCase().startsWith(segwitPrefix)) {
    addressType = "p2wpkh";
    derivedAddress = bitcoin.payments.p2wpkh({ pubkey: pubKeyBuf, network }).address;
  } else if (claimed.startsWith(isBech32Main ? "3" : "2")) {
    addressType = "p2sh-p2wpkh";
    const p2wpkh = bitcoin.payments.p2wpkh({ pubkey: pubKeyBuf, network });
    derivedAddress = bitcoin.payments.p2sh({ redeem: p2wpkh, network }).address;
  } else if (claimed.startsWith(isBech32Main ? "1" : "m") || (!isBech32Main && claimed.startsWith("n"))) {
    addressType = "p2pkh";
    derivedAddress = bitcoin.payments.p2pkh({ pubkey: pubKeyBuf, network }).address;
  }

  if (!derivedAddress || !addressType) {
    return { valid: false, addressType: null };
  }

  // [标注 3] Bech32/Bech32m 地址大小写不敏感，Base58 地址（Legacy / P2SH）严格区分大小写
  const isBech32 = addressType === "p2tr" || addressType === "p2wpkh";
  const valid = isBech32
    ? safeAsciiEqual(derivedAddress.toLowerCase(), claimed.toLowerCase())
    : safeAsciiEqual(derivedAddress, claimed);

  return { valid, addressType, derivedAddress };
}`,
      ),

      h2("微服务工程化：独立网络、真实 IP 审计与抗 DoS 防护"),
      p(
        "密码学验签属于计算密集型热路径（椭圆曲线点乘与哈希运算），直接塞进业务单体不仅容易引入原生依赖版本冲突（例如 ",
        c("tiny-secp256k1"),
        " 的 WASM/C++ 绑定与 Python/Go 主后端异构），也容易在突发恶意请求下拖垮业务接口。因此我们将验签抽离为独立容器化 Express 服务，只暴露在 Docker 内部私有网络上：",
      ),
      codeBlock(
        "typescript",
        `// [服务边界] 容器化 Express 验签微服务入口：入参限长 + 真实 IP 审计 + 零敏感信息泄漏
import express, { type Request, type Response } from "express";
import { verifyBitcoinSignature } from "./verify-signature.js";
import { verifyDerivedBitcoinAddress } from "./verify-address.js";

const app = express();

// [标注 1] 显式限定仅信任前置 1 跳反向代理，防止攻击者伪造 X-Forwarded-For 污染审计日志
app.set("trust proxy", 1);
// 限制请求体最大 8 KB，杜绝超大 Base64 载荷耗尽事件循环
app.use(express.json({ limit: "8kb" }));

function resolveClientIp(req: Request): string {
  const cfIp = req.header("cf-connecting-ip");
  if (cfIp && cfIp.trim().length > 0) return cfIp.trim();
  return req.ip || req.socket.remoteAddress || "unknown";
}

app.post("/verify-signature", (req: Request, res: Response) => {
  const startedAt = performance.now();
  const { message, signature, address, publicKey, walletType } = req.body ?? {};

  if (
    typeof message !== "string" ||
    message.length === 0 ||
    message.length > 2048 ||
    typeof signature !== "string" ||
    typeof address !== "string" ||
    typeof publicKey !== "string"
  ) {
    res.status(400).json({ valid: false, error: "INVALID_PAYLOAD" });
    return;
  }

  const result = verifyBitcoinSignature({ message, signature, address, publicKey, walletType });

  // [标注 2] 结构化安全审计：记录脱敏地址前缀、真实客户端 IP 与校验耗时，不记录完整签名原文
  console.info(
    JSON.stringify({
      event: "btc.verify_signature",
      valid: result.valid,
      strategy: result.strategy,
      walletType: walletType ?? "unknown",
      addressPrefix: address.slice(0, 6),
      clientIp: resolveClientIp(req),
      durationMs: Math.round(performance.now() - startedAt),
    }),
  );

  res.status(result.valid ? 200 : 401).json({ valid: result.valid, strategy: result.strategy });
});

app.post("/verify-address", (req: Request, res: Response) => {
  const { publicKey, address, network } = req.body ?? {};
  if (typeof publicKey !== "string" || typeof address !== "string") {
    res.status(400).json({ valid: false, error: "INVALID_PAYLOAD" });
    return;
  }

  const result = verifyDerivedBitcoinAddress({
    publicKeyHex: publicKey,
    claimedAddress: address,
    networkName: network === "testnet" ? "testnet" : "mainnet",
  });

  res.status(result.valid ? 200 : 401).json({
    valid: result.valid,
    addressType: result.addressType,
  });
});

app.get("/healthz", (_req: Request, res: Response) => {
  res.status(200).json({ status: "ok", service: "btc-signature-verifier" });
});`,
      ),

      h2("多钱包联调踩坑记录与安全清单"),
      ul(
        li(
          p(
            b("Xverse 双地址张冠李戴问题："),
            "Xverse 钱包一次授权会同时返回 ",
            c("payment"),
            "（Nested SegWit ",
            c("3..."),
            "）和 ",
            c("ordinals"),
            "（Taproot ",
            c("bc1p..."),
            "）两套地址与公钥。前端适配器必须把“签名的地址”和“对应的公钥”成对透传给后端，不能把 Payment 公钥和 Ordinals 地址混在一起验签。",
          ),
        ),
        li(
          p(
            b("Taproot 地址禁止跳步校验："),
            "严禁仅凭前端传入的 ",
            c("address"),
            " 作为用户主键而不跑 ",
            c("/verify-address"),
            "。业务后端必须在同一登录事务里串联调用两个接口，并在任何一步返回 ",
            c("false"),
            " 时立即拒绝登录。",
          ),
        ),
        li(
          p(
            b("锁定比特币网络防止跨网冒用："),
            "生产服务必须默认锁定 ",
            c("bitcoin.networks.bitcoin"),
            "（主网），不接受前端自由传入 ",
            c("network: 'testnet'"),
            " 来绕过地址前缀检查。",
          ),
        ),
        li(
          p(
            b("容器镜像固定 Node 与椭圆曲线绑定："),
            c("tiny-secp256k1"),
            " 在不同 Node 主版本和 CPU 架构（x86_64 / arm64）下的 WASM 加载与原生编译行为可能存在差异；通过固定多阶段 Dockerfile 基础镜像并在镜像构建阶段执行一组真实主网/Taproot 向量冒烟测试，可确保每次发布零回归。",
          ),
        ),
      ),
    ),
  },
];
