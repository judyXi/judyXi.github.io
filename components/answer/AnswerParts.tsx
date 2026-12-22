// 解答頁（layout: answer）在文章頁上多出來的部分：查核日期、草稿提示、短片、結構化資料。
import { ShieldCheck, RefreshCw, PlayCircle } from "lucide-react";
import type { Post } from "@/lib/posts";
import { SITE } from "@/lib/site";
import {
  answerJsonLd, extractFaq, formatDate, formatTaipei, jsonLdString,
  shortsUrl, taipeiTime, videoMode,
} from "@/lib/answer";
import ShortsPlayer from "./ShortsPlayer";
import "./answer.css";

export function AnswerJsonLd({ post, content }: { post: Post; content: string }) {
  const data = answerJsonLd(post, extractFaq(content));
  return (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />
  );
}

// 標題下方：法規查核日期、最後更新日
export function AnswerBadges({ post, sourcesId }: { post: Post; sourcesId?: string }) {
  if (!post.checked && !post.updated) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-base text-muted mt-2">
      {post.checked && (
        <a href={sourcesId ? `#${sourcesId}` : undefined} className="flex items-center gap-1.5 hover:text-link">
          <ShieldCheck size={15} />
          官方資料查核 {formatDate(post.checked)}
        </a>
      )}
      {post.updated && post.updated !== post.publishedDate && (
        <span className="flex items-center gap-1.5">
          <RefreshCw size={14} />
          更新 {formatDate(post.updated)}
        </span>
      )}
    </div>
  );
}

// 只在本機預覽出現，正式站不會有
export function DraftBanner() {
  return (
    <div className="answer-draft" role="note">
      草稿預覽：這一頁只在你的電腦看得到，還沒上線。
    </div>
  );
}

// 文末的短片區：已公開才放播放器；排程中只寫上線時間；其他情況只給頻道連結
export function ShortsBlock({ post }: { post: Post }) {
  const v = post.video;
  if (!v) return null;
  const mode = videoMode(v);
  const at = taipeiTime(v.publicAt);
  return (
    <section className="answer-shorts" aria-labelledby="shorts-title">
      <h2 id="shorts-title" className="answer-shorts-title">
        <PlayCircle size={20} />
        一分鐘短片版
      </h2>
      {mode === "play" && (
        <>
          <ShortsPlayer id={v.id} title={v.title || post.title} />
          <p className="answer-shorts-note">
            <a href={shortsUrl(v.id)} target="_blank" rel="noreferrer">在 YouTube 開啟這支短片</a>
          </p>
        </>
      )}
      {mode === "upcoming" && at && (
        <p className="answer-shorts-note">
          這題的短片 {formatTaipei(at)} 在 YouTube 上線。上面的文字版已經把答案講完了，想先看看其他短片，可以到
          <a href={SITE.social.youtube} target="_blank" rel="noreferrer">YouTube 頻道</a>。
        </p>
      )}
      {mode === "channel" && (
        <p className="answer-shorts-note">
          這題也有一分鐘短片版，放在
          <a href={SITE.social.youtube} target="_blank" rel="noreferrer">YouTube 頻道</a>。
        </p>
      )}
    </section>
  );
}
