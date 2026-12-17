import React from 'react';
import { Post, PostReaction, ReactionType } from '../../../types';
import { PostCard } from '../PostCard';

interface StreamLayoutProps {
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

export const StreamLayout: React.FC<StreamLayoutProps> = ({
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
  const sorted = [...posts].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {sorted.map((post) => (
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
