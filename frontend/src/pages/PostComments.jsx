import { Link, useParams } from "react-router-dom";
import Comments from "../components/Comments";

export default function PostComments() {
  const { postId } = useParams();
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-8">
      <nav className="mb-8"><Link to="/" className="text-text-secondary hover:text-text-primary">← Home</Link></nav>
      <Comments key={postId} postId={postId} />
    </main>
  );
}
