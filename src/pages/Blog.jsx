import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ArrowRight, X, Loader2, AlertCircle, BookOpen } from 'lucide-react';
import { BLOG_CATEGORIES } from '../data/blogPosts';
import { blogAPI, getErrorMessage } from '../services/api';

export default function Blog() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const fetchBlogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = { limit: 30 };
      if (searchTerm.trim()) params.search = searchTerm.trim();
      if (selectedCategory !== 'All') params.category = selectedCategory;

      const { data } = await blogAPI.getAll(params);
      setPosts(Array.isArray(data?.data) ? data.data : []);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Failed to fetch blog articles.'));
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [searchTerm, selectedCategory]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBlogs();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchBlogs]);

  return (
    <div className="min-h-screen bg-dark-950 py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
      <div className="text-center max-w-3xl mx-auto">
        <span className="text-xs font-mono font-bold text-neon uppercase tracking-widest">
          EVIDENCE-BASED FITNESS JOURNAL
        </span>
        <h1 className="text-3xl sm:text-5xl font-black font-display text-white mt-1 uppercase">
          SCIENCE & TRAINING BLOG
        </h1>
        <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
          Deep dives into exercise physiology, molecular signaling, hyper-precise sports nutrition, and the dismantling of pervasive fitness myths.
        </p>
      </div>

      <div className="space-y-4 max-w-4xl mx-auto">
        <div className="relative">
          <Search className="w-5 h-5 text-zinc-500 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search articles on hypertrophy, creatine, sleep, protein timing, deadlifts..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-dark-900 border border-dark-700 rounded-2xl pl-12 pr-10 py-3.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-neon transition-colors"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none justify-start sm:justify-center">
          {BLOG_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
                selectedCategory === cat
                  ? 'bg-neon text-black font-bold border-neon shadow-neon-sm'
                  : 'bg-dark-900 text-zinc-300 border-dark-700 hover:border-dark-600 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-zinc-400">
          <Loader2 className="w-8 h-8 animate-spin text-neon" />
          <p className="text-xs font-mono uppercase">Fetching Scientific Articles...</p>
        </div>
      ) : errorMsg ? (
        <div className="p-8 rounded-3xl bg-red-500/10 border border-red-500/30 text-center space-y-3">
          <AlertCircle className="w-8 h-8 mx-auto text-red-400" />
          <p className="text-xs text-red-300">{errorMsg}</p>
          <button onClick={fetchBlogs} className="px-4 py-2 rounded-xl bg-neon text-black text-xs font-bold">
            Retry
          </button>
        </div>
      ) : posts.length === 0 ? (
        <div className="py-20 text-center text-zinc-500 bg-dark-900 rounded-3xl border border-dark-700 p-8">
          <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm font-bold text-white">No articles found</p>
          <p className="text-xs text-zinc-400 mt-1">Try a different search keyword or category.</p>
        </div>
      ) : (
        <>
          {selectedCategory === 'All' && !searchTerm && posts[0] && (
            <div
              onClick={() => navigate(`/blog/${posts[0].slug || posts[0]._id}`)}
              className="group relative rounded-3xl bg-dark-900 border border-dark-700/80 hover:border-neon/50 overflow-hidden cursor-pointer transition-all duration-300 shadow-2xl grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <div className="lg:col-span-7 relative h-72 sm:h-96 overflow-hidden">
                <img
                  src={posts[0].image}
                  alt={posts[0].title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-dark-900 via-transparent to-transparent lg:hidden" />
              </div>

              <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-neon text-black font-mono uppercase">
                      {posts[0].category}
                    </span>
                    <span className="text-xs text-zinc-500 font-mono">FEATURED PUBLICATION</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-white group-hover:text-neon transition-colors leading-tight">
                    {posts[0].title}
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-300 mt-3 line-clamp-3 leading-relaxed">
                    {posts[0].summary}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-dark-700/60 flex items-center justify-between">
                  <div className="text-xs text-zinc-400 font-mono">
                    <p className="text-white font-semibold">{posts[0].author}</p>
                    <span>
                      {posts[0].createdAt ? new Date(posts[0].createdAt).toLocaleDateString() : 'Published'} •{' '}
                      {posts[0].readTime}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neon group-hover:translate-x-1 transition-transform">
                    <span>Read Article</span>
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {posts.map((post) => (
              <div
                key={post._id || post.slug}
                onClick={() => navigate(`/blog/${post.slug || post._id}`)}
                className="group rounded-2xl bg-dark-900 border border-dark-700/80 hover:border-neon/40 overflow-hidden cursor-pointer transition-all duration-300 flex flex-col justify-between shadow-card hover:-translate-y-1"
              >
                <div className="relative h-52 w-full overflow-hidden bg-dark-950">
                  <img
                    src={post.image}
                    alt={post.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-3 left-3 bg-dark-950/80 backdrop-blur-md px-2.5 py-0.5 rounded text-[10px] font-bold text-neon border border-neon/30">
                    {post.category}
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] text-zinc-500 font-mono">
                      {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : 'Article'} • {post.readTime}
                    </span>
                    <h3 className="text-base font-bold text-white group-hover:text-neon transition-colors mt-1 line-clamp-2">
                      {post.title}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-2 line-clamp-3 leading-relaxed">
                      {post.summary}
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-dark-800 flex items-center justify-between text-xs font-semibold text-neon">
                    <span className="text-zinc-400 font-normal">{(post.author || 'IRONPULSE').split(',')[0]}</span>
                    <span className="inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>Read</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
