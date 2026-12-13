// CM-1b UX2: where a "talk about it" link goes. A guest lands on the forum (the board), never on the chat wall. With the chat off there is no chat
// link at all: the forum is the only place. Pure, so the server and the islands share it.

/** The path of the "talk about it" button of a space: the chat room for a signed-in fan when the chat is on, else the board. */
export function talkPath(slug: string, chat: boolean, signedIn: boolean): string {
  return chat && signedIn ? `/community/${slug}/chat/general` : `/community/${slug}/posts`;
}
