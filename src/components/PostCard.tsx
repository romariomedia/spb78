import { AvatarImage } from './AvatarImage';
import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Heart, MessageCircle, Share2, Send } from 'lucide-react';
import { FeedPost } from '../lib/types';
import { cldSrcSet, photoUrl, avatarUrl } from '../services/cloudinary';
import { relativeTimeLabel } from '../utils/time';
import './EliteFeed.css';

interface PostCardProps {
 post:FeedPost; currentUserId:string; currentUserAvatar?:string; isCommentsOpen:boolean; commentDraft:string;
 onToggleLike:(post:FeedPost)=>void; onToggleComments:(postId:string)=>void; onShare:(post:FeedPost)=>void;
 onCommentDraftChange:(text:string)=>void; onSendComment:(postId:string)=>void;
}
const PostCardInner:React.FC<PostCardProps>=({post,currentUserId,currentUserAvatar,isCommentsOpen,commentDraft,onToggleLike,onToggleComments,onShare,onCommentDraftChange,onSendComment})=>{
 const reduced=useReducedMotion();
 const likes=post.likes||[],isLiked=likes.includes(currentUserId),comments=post.comments||[];
 const count=Math.max(comments.length,Number(post.commentsCount)||0);
 const send=()=>{if(commentDraft.trim())onSendComment(post.id);};
 return <article className="sb-elite-card sb-feed-post" aria-label={'Публикация: '+post.authorName}>
  <header className="sb-feed-post-header">
   <AvatarImage src={avatarUrl(post.authorAvatar,80)} alt="" loading="lazy" className="sb-feed-avatar"/>
   <div className="sb-feed-post-author">
    <h3>{post.authorName}{post.authorPlan==='premium'&&<span className="sb-profile-elite-badge">PREMIUM</span>}</h3>
    <time>{relativeTimeLabel(post.createdAt)}</time>
   </div>
   {post.sportTag&&<span className="sb-feed-sport-tag">{post.sportTag}</span>}
  </header>
  {post.content&&<p className="sb-feed-post-text">{post.content}</p>}
  {post.mediaUrl&&<div className="sb-feed-post-media">
   {post.mediaType==='video'?<video src={post.mediaUrl} controls playsInline preload="none"/>:
    <img src={photoUrl(post.mediaUrl,1080)} srcSet={cldSrcSet(post.mediaUrl)} sizes="(max-width:640px) 100vw, 720px" alt="Фото публикации" loading="lazy" decoding="async"/>}
  </div>}
  <div className="sb-feed-post-actions">
   <button type="button" aria-pressed={isLiked} aria-label={isLiked?'Убрать отметку «Нравится»':'Отметить «Нравится»'} onClick={()=>onToggleLike(post)}><Heart size={20} fill={isLiked?'currentColor':'none'}/><span>{likes.length}</span><small>Нравится</small></button>
   <button type="button" aria-expanded={isCommentsOpen} aria-label="Комментарии" onClick={()=>onToggleComments(post.id)}><MessageCircle size={20}/><span>{count}</span><small>Комментарии</small></button>
   <button type="button" aria-label="Поделиться" onClick={()=>onShare(post)}><Share2 size={19}/><small>Поделиться</small></button>
  </div>
  <AnimatePresence>{isCommentsOpen&&<motion.section initial={reduced?false:{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={reduced?{opacity:0}:{height:0,opacity:0}} className="sb-feed-comments" aria-label="Обсуждение публикации">
   <h4>Обсуждение <span>{count}</span></h4>
   {comments.length? <div className="sb-feed-comments-list">{comments.map(c=><div key={c.id} className="sb-feed-comment">
    <AvatarImage src={c.authorAvatar||(c.authorId===currentUserId?currentUserAvatar:undefined)} alt="" loading="lazy"/>
    <div><header><strong>{c.authorName}</strong><time>{relativeTimeLabel(c.createdAt)}</time></header><p>{c.content}</p></div>
   </div>)}</div>:<p className="sb-feed-comments-empty">Пока нет комментариев. Поддержи спортсмена первым.</p>}
   <form className="sb-feed-comment-form" onSubmit={e=>{e.preventDefault();send();}}>
    <input type="text" aria-label="Текст комментария" placeholder="Написать комментарий…" value={commentDraft} onChange={e=>onCommentDraftChange(e.target.value)}/>
    <button type="submit" aria-label="Отправить комментарий" disabled={!commentDraft.trim()}><Send size={19}/></button>
   </form>
  </motion.section>}</AnimatePresence>
 </article>;
};
export const PostCard=React.memo(PostCardInner,(prev,next)=>prev.post===next.post&&prev.isCommentsOpen===next.isCommentsOpen&&(!prev.isCommentsOpen||prev.commentDraft===next.commentDraft)&&prev.currentUserId===next.currentUserId&&prev.currentUserAvatar===next.currentUserAvatar);
