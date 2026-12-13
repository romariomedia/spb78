import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('feed uses single branded entry, keeps virtualized posts and real media actions',()=>{
 const app=read('src/App.tsx'),intro=read('src/components/EliteFeedIntro.tsx');
 assert.match(app,/<EliteFeedIntro/);assert.match(app,/<Virtuoso/);
 assert.match(app,/<PostCard/);assert.match(app,/<CitySportsEvents/);
 assert.match(app,/<PartnerFeedSection/);assert.match(app,/<Stories/);
 assert.match(intro,/onClick=\{onCompose\}/);assert.match(intro,/onClick=\{onRecord\}/);
 const post=read('src/components/PostCard.tsx');
 assert.match(post,/aria-pressed=\{isLiked\}/);assert.match(post,/aria-expanded=\{isCommentsOpen\}/);
 assert.match(post,/onShare\(post\)/);assert.match(post,/onSendComment\(post.id\)/);
 assert.match(post,/controls playsInline preload="none"/);
});
test('feed and guide use semantic Elite accent and authentic emblem',()=>{
 const css=read('src/components/EliteFeed.css'),guide=read('src/components/WelcomeGuide.tsx');
 assert.match(css,/var\(--sb-elite-accent\)/);
 assert.match(css,/var\(--sb-elite-surface\)/);
 assert.match(guide,/\/elite\/s78-original.png/);
 assert.match(guide,/ELITE PERFORMANCE/);
});
