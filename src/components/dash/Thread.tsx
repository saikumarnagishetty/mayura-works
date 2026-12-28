import type { Action } from "@/lib/action";
import { when } from "@/lib/format";
import type { Message } from "@/lib/types";
import { Area, Form } from "./form";
import { ScrollEnd } from "./ScrollEnd";
import { Empty } from "./ui";

/** The conversation about one project. Your side is on the right. */
export function Thread({ messages, projectId, mine, send }: { messages: Message[]; projectId: string; mine: "agency" | "client"; send: Action }) {
  return (
    <>
      {messages.length ? (
        <ScrollEnd count={messages.length} className="mb-6 max-h-[32rem] space-y-3 overflow-y-auto pr-1" tabIndex={0} aria-label="Messages">
          {messages.map((m) => {
            const own = m.from_agency === (mine === "agency");
            return (
              <li key={m.id} className={`w-fit max-w-[88%] rounded-xl px-4 py-3 sm:max-w-[75%] ${own ? "ms-auto rounded-br-sm bg-peacock" : "rounded-bl-sm bg-ivory/9"}`}>
                <p className="text-[0.96rem] text-ivory/80">{own ? "You" : m.sender_name}, {when(m.created_at)}</p>
                <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
              </li>
            );
          })}
        </ScrollEnd>
      ) : <Empty>{mine === "agency" ? "No messages yet. What you write here reaches the client by email and in their portal." : "No messages yet. Write to the founders here and they will reply in the same place."}</Empty>}
      <Form action={send} hidden={{ project_id: projectId }} submit="Send message" clear>
        <Area name="body" label="Write a message" rows={3} />
      </Form>
    </>
  );
}
