import React from 'react';
import { Post, PostReaction, ReactionType } from '../../../types';
import { PostCard } from '../PostCard';

interface LayoutProps {
  posts: Post[];
  reactions: PostReaction[];
  currentUserId?: string;
  canEdit: boolean;
  onEdit: (post: Post) => void;
  onDelete: (post: Post) => void;
  onColorChange: (post: Post, color: string) => void;
  onToggleReaction: (post: Post, type: ReactionType) => void;
  onOpenDetail: (post: Post) => void;
}

export const GridLayout: React.FC<LayoutProps> = ({
  posts,
  reactions,
  currentUserId,
  canEdit,
  onEdit,
  onDelete,
  onColorChange,
  onToggleReaction,
  onOpenDetail,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start">
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          reactions={reactions}
          currentUserId={currentUserId}
          canEdit={canEdit}
          onEdit={onEdit}
          onDelete={onDelete}
          onColorChange={onColorChange}
          onToggleReaction={onToggleReaction}
          onOpenDetail={onOpenDetail}
        />
      ))}
    </div>
  );
};
