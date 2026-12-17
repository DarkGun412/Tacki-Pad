import React from 'react';
import { Post, PostReaction, ReactionType } from '../../../types';
import { PostCard } from '../PostCard';

interface MasonryLayoutProps {
  posts: Post[];
  reactions: PostReaction[];
  currentUserId?: string;
  canEdit: boolean;
  allowComments?: boolean;
  allowReactions?: boolean;
  onEdit: (post: Post) => void;
  onDelete: (post: Post) => void;
  onColorChange: (post: Post, color: string) => void;
  onToggleReaction: (post: Post, type: ReactionType) => void;
  onOpenDetail: (post: Post) => void;
}

export const MasonryLayout: React.FC<MasonryLayoutProps> = ({ posts, ...rest }) => (
  <div className="columns-1 sm:columns-2 md:columns-3 xl:columns-4 min-[1720px]:columns-5 min-[2200px]:columns-6 gap-3.5 xl:gap-4">
    {posts.map((post) => (
      <div key={post.id} className="break-inside-avoid mb-3.5 xl:mb-4">
        <PostCard post={post} {...rest} />
      </div>
    ))}
  </div>
);
