// app/page.tsx
'use client';

import { useState, useCallback } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { 
  Search, 
  Copy, 
  Download, 
  ExternalLink, 
  Loader2,
  AlertCircle,
  CheckCircle2,
  FileVideo,
  Link as LinkIcon,
  X
} from 'lucide-react';

interface ExtractedLink {
  url: string;
  type: 'm3u8' | 'mp4' | 'other';
  source: string;
}

interface ExtractionResult {
  success: boolean;
  links: ExtractedLink[];
  totalFound: number;
  error?: string;
  metadata?: {
    pageTitle?: string;
    pageUrl?: string;
    extractedAt: string;
  };
}

export default function Home() {
  const [url, setUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<ExtractionResult | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [includeDynamic, setIncludeDynamic] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'm3u8' | 'mp4'>('all');

  const validateUrl = (input: string): boolean => {
    try {
      const urlObj = new URL(input);
      return urlObj.protocol === 'http:' || urlObj.protocol === 'https:';
    } catch {
      return false;
    }
  };

  const extractLinks = useCallback(async () => {
    if (!url.trim()) {
      toast.error('Please enter a URL');
      return;
    }

    if (!validateUrl(url)) {
      toast.error('Please enter a valid URL (include http:// or https://)');
      return;
    }

    setIsLoading(true);
    setResults(null);

    try {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: url.trim(),
          includeDynamic,
          depth: showAdvanced ? 'deep' : 'shallow',
        }),
      });

      const data: ExtractionResult = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to extract links');
      }

      setResults(data);
      
      if (data.links.length === 0) {
        toast.custom((t) => (
          <div className={`${t.visible ? 'animate-enter' : 'animate-leave'} max-w-md w-full bg-yellow-50 dark:bg-yellow-900/20 shadow-lg rounded-lg pointer-events-auto flex ring-1 ring-black ring-opacity-5`}>
            <div className="flex-1 p-4">
              <div className="flex items-start">
                <div className="flex-shrink-0 pt-0.5">
                  <AlertCircle className="h-5 w-5 text-yellow-400" />
                </div>
                <div className="ml-3 flex-1">
                  <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                    No links found
                  </p>
                  <p className="mt-1 text-sm text-yellow-700 dark:text-yellow-300">
                    No M3U8 or MP4 links were found on this page.
                  </p>
                </div>
                <button
                  onClick={() => toast.dismiss(t.id)}
                  className="ml-4 flex-shrink-0 flex"
                >
                  <X className="h-5 w-5 text-yellow-400 hover:text-yellow-500" />
                </button>
              </div>
            </div>
          </div>
        ));
      } else {
        toast.success(`Found ${data.links.length} link${data.links.length > 1 ? 's' : ''}!`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to extract links');
      setResults({
        success: false,
        links: [],
        totalFound: 0,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      });
    } finally {
      setIsLoading(false);
    }
  }, [url, includeDynamic, showAdvanced]);

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !isLoading) {
      extractLinks();
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied to clipboard!');
    } catch {
      toast.error('Failed to copy');
    }
  };

  const downloadLink = (url: string, filename?: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || url.split('/').pop() || 'video';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const getFilteredLinks = (): ExtractedLink[] => {
    if (!results?.links) return [];
    if (filterType === 'all') return results.links;
    return results.links.filter(link => link.type === filterType);
  };

  const getFileIcon = (type: string) => {
    switch (type) {
      case 'm3u8':
        return <FileVideo className="h-5 w-5 text-blue-500" />;
      case 'mp4':
        return <FileVideo className="h-5 w-5 text-green-500" />;
      default:
        return <LinkIcon className="h-5 w-5 text-gray-400" />;
    }
  };

  const getTypeBadge = (type: string) => {
    const styles = {
      m3u8: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
      mp4: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
      other: 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-300',
    };
    return styles[type as keyof typeof styles] || styles.other;
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800">
      <Toaster position="top-right" />
      
      <div className="container mx-auto px-4 py-12 max-w-4xl">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center p-3 bg-blue-100 dark:bg-blue-900/30 rounded-2xl mb-4">
            <FileVideo className="h-10 w-10 text-blue-600 dark:text-blue-400" />
          </div>
          <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
            M3U8/MP4 Extractor
          </h1>
          <p className="mt-3 text-gray-600 dark:text-gray-400 text-lg">
            Extract video stream links from any webpage
          </p>
        </div>

        {/* Input Form */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 md:p-8">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 relative">
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="https://example.com/video-page"
                className="w-full px-4 py-3 pl-12 pr-4 rounded-xl border-2 border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all outline-none text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400"
                disabled={isLoading}
              />
              <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
            </div>
            
            <button
              onClick={extractLinks}
              disabled={isLoading}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold rounded-xl transition-all duration-200 flex items-center justify-center gap-2 min-w-[140px] shadow-lg shadow-blue-600/30 hover:shadow-blue-600/40"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Extracting...
                </>
              ) : (
                <>
                  <Search className="h-5 w-5" />
                  Extract
                </>
              )}
            </button>
          </div>

          {/* Advanced Options Toggle */}
          <div className="mt-4 flex items-center justify-between">
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-sm text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400 transition-colors flex items-center gap-1"
            >
              <span>{showAdvanced ? '▼' : '▶'} Advanced Options</span>
            </button>
            
            {isLoading && (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Scanning page...</span>
              </div>
            )}
          </div>

          {/* Advanced Options Panel */}
          {showAdvanced && (
            <div className="mt-4 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-200 dark:border-gray-700">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="includeDynamic"
                  checked={includeDynamic}
                  onChange={(e) => setIncludeDynamic(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                />
                <label htmlFor="includeDynamic" className="text-sm text-gray-700 dark:text-gray-300">
                  Include dynamically loaded content (slower, more thorough)
                </label>
              </div>
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400 ml-7">
                Uses headless browser to render JavaScript before extraction
              </p>
            </div>
          )}
        </div>

        {/* Results Section */}
        {results && (
          <div className="mt-8">
            {/* Results Header */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden">
              <div className="p-6 border-b border-gray-200 dark:border-gray-700">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                      {results.success ? (
                        <CheckCircle2 className="h-6 w-6 text-green-500" />
                      ) : (
                        <AlertCircle className="h-6 w-6 text-red-500" />
                      )}
                      {results.success ? 'Extraction Complete' : 'Extraction Failed'}
                    </h2>
                    {results.metadata?.pageTitle && (
                      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        {results.metadata.pageTitle}
                      </p>
                    )}
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      Found {results.totalFound} link{results.totalFound !== 1 ? 's' : ''}
                    </p>
                  </div>
                  
                  {/* Filter Buttons */}
                  {results.links.length > 0 && (
                    <div className="flex gap-2">
                      {(['all', 'm3u8', 'mp4'] as const).map((type) => (
                        <button
                          key={type}
                          onClick={() => setFilterType(type)}
                          className={`px-3 py-1 text-sm font-medium rounded-lg transition-colors ${
                            filterType === type
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                          }`}
                        >
                          {type === 'all' ? 'All' : type.toUpperCase()}
                          {type !== 'all' && (
                            <span className="ml-1 text-xs opacity-75">
                              ({results.links.filter(l => l.type === type).length})
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {results.error && (
                  <div className="mt-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                    <p className="text-red-700 dark:text-red-300 text-sm flex items-start gap-2">
                      <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                      <span>{results.error}</span>
                    </p>
                  </div>
                )}
              </div>

              {/* Links List */}
              {getFilteredLinks().length > 0 ? (
                <div className="divide-y divide-gray-200 dark:divide-gray-700">
                  {getFilteredLinks().map((link, index) => (
                    <div
                      key={`${link.url}-${index}`}
                      className="p-4 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors group"
                    >
                      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start gap-3">
                            {getFileIcon(link.type)}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${getTypeBadge(link.type)}`}>
                                  {link.type.toUpperCase()}
                                </span>
                                <span className="text-xs text-gray-500 dark:text-gray-400">
                                  {link.source}
                                </span>
                              </div>
                              <p className="mt-1 text-sm text-gray-800 dark:text-gray-200 truncate font-mono">
                                {link.url}
                              </p>
                            </div>
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button
                            onClick={() => window.open(link.url, '_blank')}
                            className="p-2 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20"
                            title="Open in new tab"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => copyToClipboard(link.url)}
                            className="p-2 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20"
                            title="Copy to clipboard"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => downloadLink(link.url)}
                            className="p-2 text-gray-400 hover:text-green-600 dark:hover:text-green-400 transition-colors rounded-lg hover:bg-green-50 dark:hover:bg-green-900/20"
                            title="Download"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center">
                  <div className="inline-flex items-center justify-center p-4 bg-gray-100 dark:bg-gray-700 rounded-full mb-3">
                    <AlertCircle className="h-8 w-8 text-gray-400" />
                  </div>
                  <p className="text-gray-500 dark:text-gray-400">
                    {filterType === 'all' 
                      ? 'No links found' 
                      : `No ${filterType.toUpperCase()} links found`}
                  </p>
                  {filterType !== 'all' && (
                    <button
                      onClick={() => setFilterType('all')}
                      className="mt-2 text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400"
                    >
                      Show all links
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Stats Footer */}
            {results.links.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-sm text-gray-500 dark:text-gray-400">
                <div className="flex items-center gap-4">
                  <span>Total: {results.links.length}</span>
                  <span>•</span>
                  <span>M3U8: {results.links.filter(l => l.type === 'm3u8').length}</span>
                  <span>•</span>
                  <span>MP4: {results.links.filter(l => l.type === 'mp4').length}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span>Extracted at: {new Date(results.metadata?.extractedAt || '').toLocaleTimeString()}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Empty State */}
        {!results && !isLoading && (
          <div className="mt-12 text-center">
            <div className="inline-flex items-center justify-center p-6 bg-gray-100 dark:bg-gray-800 rounded-3xl mb-4">
              <FileVideo className="h-16 w-16 text-gray-400 dark:text-gray-600" />
            </div>
            <h3 className="text-lg font-medium text-gray-700 dark:text-gray-300">
              Ready to Extract
            </h3>
            <p className="mt-2 text-gray-500 dark:text-gray-400 max-w-md mx-auto">
              Enter a URL above to extract all M3U8 and MP4 video links from the page.
              Works with most streaming sites and video players.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-4 text-xs text-gray-400 dark:text-gray-500">
              <span className="px-3 py-1 bg-gray-100 dark:bg-gray-800 rounded-full">🔹 M3U8 Playlists</span>
              <span className="px-3 py-1 bg-gray-100 dark:bg-gray-800 rounded-full">🔹 MP4 Videos</span>
              <span className="px-3 py-1 bg-gray-100 dark:bg-gray-800 rounded-full">🔹 HLS Streams</span>
            </div>
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoading && !results && (
          <div className="mt-8 bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6">
            <div className="animate-pulse space-y-4">
              <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
              <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
              <div className="space-y-2">
                <div className="h-12 bg-gray-200 dark:bg-gray-700 rounded"></div>
                <div className="h-12 bg-gray-200 dark:bg-gray-700 rounded"></div>
                <div className="h-12 bg-gray-200 dark:bg-gray-700 rounded"></div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}