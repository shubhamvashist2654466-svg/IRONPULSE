import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, Calendar, User, CheckCircle2, Share2, Loader2, AlertCircle } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { blogAPI, getErrorMessage } from '../services/api';

export default function BlogDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [post, setPost] = useState(null);
  const [relatedPosts, setRelatedPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let mounted = true;
    const loadArticle = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const [articleRes, listRes] = await Promise.all([
          blogAPI.getById(id),
          blogAPI.getAll({ limit: 4 }).catch(() => null),
        ]);

        const fetchedPost = articleRes?.data?.data?.blog;
        if (mounted) {
          setPost(fetchedPost || null);
          const allBlogs = Array.isArray(listRes?.data?.data) ? listRes.data.data : [];
          setRelatedPosts(
            allBlogs.filter((b) => b._id !== fetchedPost?._id && b.slug !== id).slice(0, 3)
          );
        }
      } catch (err) {
        if (mounted) {
          setErrorMsg(getErrorMessage(err, 'Article not found or failed to load.'));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadArticle();
    return () => {
      mounted = false;
    };
  }, [id]);

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      showToast({
        type: 'success',
        title: 'Article Link Copied!',
        message: 'Share this evidence-based study with your training partners.',
      });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-dark-950 flex flex-col items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="w-8 h-8 animate-spin text-neon" />
        <p className="text-xs font-mono uppercase">Loading Research Article...</p>
      </div>
    );
  }

  if (errorMsg || !post) {
    return (
      <div className="min-h-screen bg-dark-950 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-red-400" />
        <h2 className="text-xl font-bold text-white">Article Unavailable</h2>
        <p className="text-xs text-zinc-400 max-w-md">{errorMsg || 'This article could not be located.'}</p>
        <Link
          to="/blog"
          className="px-5 py-2.5 rounded-xl bg-neon text-black font-bold text-xs"
        >
          Back to Blog
        </Link>
      </div>
    );
  }

  return (
    <article className="min-h-screen bg-dark-950 py-10 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <Link
          to="/blog"
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-neon transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Articles</span>
        </Link>

        <button
          onClick={handleShare}
          className="p-2 rounded-xl bg-dark-900 border border-dark-700 hover:border-neon text-zinc-300 hover:text-neon transition-all flex items-center gap-1.5 text-xs font-semibold"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Share</span>
        </button>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-neon text-black uppercase font-mono">
            {post.category}
          </span>
          <span className="text-xs text-zinc-400 font-mono flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-zinc-500" />
            {post.readTime}
          </span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black font-display text-white leading-tight">
          {post.title}
        </h1>

        <div className="flex items-center gap-4 text-xs text-zinc-400 pt-2 border-t border-dark-700/60 font-mono">
          <span className="text-white font-semibold flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-neon" />
            {post.author}
          </span>
          <span>•</span>
          <span className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-zinc-500" />
            {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : 'Published'}
          </span>
        </div>
      </div>

      <div className="relative h-72 sm:h-96 w-full rounded-3xl overflow-hidden shadow-2xl border border-dark-700">
        <img src={post.image} alt={post.title} className="w-full h-full object-cover" />
      </div>

      {post.takeaways && post.takeaways.length > 0 && (
        <div className="p-6 rounded-2xl bg-dark-900 border border-neon/40 shadow-neon-sm space-y-3">
          <h3 className="text-xs font-mono font-bold text-neon uppercase tracking-wider flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-neon" />
            <span>Key Scientific Takeaways</span>
          </h3>
          <ul className="space-y-2 text-sm text-zinc-200">
            {post.takeaways.map((point, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="text-neon font-bold">•</span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-8 text-zinc-300 leading-relaxed text-base pt-4">
        {post.content && post.content.length > 0 ? (
          post.content.map((sec, idx) => (
            <div key={idx} className="space-y-3">
              <h2 className="text-xl sm:text-2xl font-bold font-display text-white">
                {sec.heading}
              </h2>
              <p className="whitespace-pre-line text-sm sm:text-base text-zinc-300 leading-relaxed">
                {sec.text}
              </p>
            </div>
          ))
        ) : (
          <p>{post.summary}</p>
        )}
      </div>

      {relatedPosts.length > 0 && (
        <div className="pt-12 border-t border-dark-700/80 space-y-6">
          <h3 className="text-xl font-bold font-display text-white">Related Research Articles</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {relatedPosts.map((rel) => (
              <div
                key={rel._id || rel.slug}
                onClick={() => navigate(`/blog/${rel.slug || rel._id}`)}
                className="p-4 rounded-2xl bg-dark-900 border border-dark-700 hover:border-neon cursor-pointer transition-all flex flex-col justify-between"
              >
                <div>
                  <span className="text-[10px] text-neon font-bold font-mono uppercase">{rel.category}</span>
                  <h4 className="text-sm font-bold text-white mt-1 line-clamp-2">{rel.title}</h4>
                </div>
                <span className="text-[11px] text-zinc-500 font-mono mt-3">{rel.readTime}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}
