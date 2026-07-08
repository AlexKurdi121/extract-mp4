import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import * as cheerio from 'cheerio';

interface ExtractedLink {
  url: string;
  type: 'm3u8' | 'mp4' | 'other';
  source: string;
  quality?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { url, includeDynamic = false } = body;

    if (!url) {
      return NextResponse.json(
        { error: 'URL is required' },
        { status: 400 }
      );
    }

    // Validate URL
    try {
      new URL(url);
    } catch {
      return NextResponse.json(
        { error: 'Invalid URL format' },
        { status: 400 }
      );
    }

    console.log('Extracting links from:', url);

    // Fetch the HTML
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
      },
      timeout: 30000,
      maxRedirects: 5,
    });

    const html = response.data;
    const $ = cheerio.load(html);

    const links: ExtractedLink[] = [];
    const foundUrls = new Set<string>();

    // Helper function to add link
    const addLink = (rawUrl: string, source: string) => {
      if (!rawUrl) return;
      
      // Check if it's a video link
      if (!rawUrl.includes('.m3u8') && !rawUrl.includes('.mp4')) return;
      
      // Clean the URL
      let cleanUrl = rawUrl.trim();
      cleanUrl = cleanUrl.replace(/\\\//g, '/');
      cleanUrl = cleanUrl.replace(/^["']|["']$/g, '');
      
      // Handle relative URLs
      if (!cleanUrl.startsWith('http')) {
        try {
          cleanUrl = new URL(cleanUrl, url).href;
        } catch {
          return;
        }
      }
      
      if (!foundUrls.has(cleanUrl)) {
        foundUrls.add(cleanUrl);
        links.push({
          url: cleanUrl,
          type: cleanUrl.includes('.m3u8') ? 'm3u8' : 'mp4',
          source: source
        });
      }
    };

    // ============================================
    // 1. EXTRACT FROM SCRIPT TAGS
    // ============================================
    const scripts = $('script').map((_, el) => $(el).html()).get().filter((content): content is string => content !== null && content !== undefined);
    const allScriptContent = scripts.join(' ');

    // Pattern 1: Handle escaped URLs with \/
    const escapedUrlPattern = /https?:\\\/\\\/[^\s"']+\.m3u8[^\s"']*/g;
    const escapedMatches = allScriptContent.match(escapedUrlPattern) || [];
    escapedMatches.forEach(match => {
      addLink(match, 'script-escaped');
    });

    // Pattern 2: Standard URLs
    const urlPatterns = [
      /https?:\/\/[^\s"']+\.m3u8[^\s"']*/g,
      /https?:\/\/[^\s"']+\.mp4[^\s"']*/g,
      /["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/g,
      /["'](https?:\/\/[^"']+\.mp4[^"']*)["']/g,
    ];

    urlPatterns.forEach(pattern => {
      const matches = allScriptContent.match(pattern) || [];
      matches.forEach(match => {
        const cleanMatch = match.replace(/^["']|["']$/g, '');
        addLink(cleanMatch, 'script-regex');
      });
    });

    // Pattern 3: Extract from streams array
    const streamPatterns = [
      /streams\s*=\s*\[([^\]]+)\]/g,
      /sources\s*:\s*\[([^\]]+)\]/g,
      /playlist\s*:\s*["']([^"']+)["']/g,
      /url\s*:\s*["']([^"']+)["']/g,
      /source\s*:\s*["']([^"']+)["']/g,
      /file\s*:\s*["']([^"']+)["']/g,
      /src\s*:\s*["']([^"']+)["']/g,
    ];

    streamPatterns.forEach(pattern => {
      const matches = allScriptContent.match(pattern) || [];
      matches.forEach(match => {
        const urlMatch = match.match(/https?:[^"'\s]+\.(m3u8|mp4)[^"'\s]*/);
        if (urlMatch) {
          addLink(urlMatch[0], 'stream-array');
        }
      });
    });

    // ============================================
    // 2. EXTRACT FROM HTML ATTRIBUTES (FIXED)
    // ============================================
    // From src attributes - with proper null checking
    $('[src]').each((_, element) => {
      const src = $(element).attr('src');
      if (src) {
        addLink(src, 'attribute-src');
      }
    });

    // From href attributes
    $('[href]').each((_, element) => {
      const href = $(element).attr('href');
      if (href) {
        addLink(href, 'attribute-href');
      }
    });

    // ============================================
    // 3. EXTRACT FROM VIDEO ELEMENTS (FIXED)
    // ============================================
    $('video source').each((_, element) => {
      const src = $(element).attr('src');
      if (src) {
        addLink(src, 'video-source');
      }
    });

    $('video').each((_, element) => {
      const src = $(element).attr('src');
      if (src) {
        addLink(src, 'video-src');
      }
    });

    // ============================================
    // 4. EXTRACT FROM DATA ATTRIBUTES (FIXED)
    // ============================================
    const dataAttrs = ['data-src', 'data-url', 'data-href', 'data-file', 'data-video', 'data-stream'];
    dataAttrs.forEach(attr => {
      $(`[${attr}]`).each((_, element) => {
        const value = $(element).attr(attr);
        if (value) {
          addLink(value, `data-${attr}`);
        }
      });
    });

    // ============================================
    // 5. EXTRACT FROM JSON-LIKE STRUCTURES
    // ============================================
    const jsonPatterns = [
      /{"url"\s*:\s*"([^"]+\.m3u8[^"]*)"}/g,
      /{"url"\s*:\s*"([^"]+\.mp4[^"]*)"}/g,
      /{"src"\s*:\s*"([^"]+\.m3u8[^"]*)"}/g,
      /{"src"\s*:\s*"([^"]+\.mp4[^"]*)"}/g,
      /{"file"\s*:\s*"([^"]+\.m3u8[^"]*)"}/g,
      /{"file"\s*:\s*"([^"]+\.mp4[^"]*)"}/g,
    ];

    jsonPatterns.forEach(pattern => {
      const matches = allScriptContent.match(pattern) || [];
      matches.forEach(match => {
        const urlMatch = match.match(/https?:[^"'\s]+\.(m3u8|mp4)[^"'\s]*/);
        if (urlMatch) {
          addLink(urlMatch[0], 'json-object');
        }
      });
    });

    // ============================================
    // 6. EXTRACT FROM IFRAME SRC (FIXED)
    // ============================================
    $('iframe').each((_, element) => {
      const src = $(element).attr('src');
      if (src && (src.includes('player') || src.includes('embed') || src.includes('video'))) {
        console.log('Found iframe with player:', src);
        // Optionally add iframe URL as a potential source
        addLink(src, 'iframe-src');
      }
    });

    // ============================================
    // 7. ADDITIONAL: Extract from object tags
    // ============================================
    $('object, embed').each((_, element) => {
      const data = $(element).attr('data') || $(element).attr('src');
      if (data) {
        addLink(data, 'object-embed');
      }
    });

    // ============================================
    // 8. GET PAGE TITLE
    // ============================================
    const pageTitle = $('title').text() || 'Unknown Page';

    console.log(`Found ${links.length} unique links from ${url}`);
    console.log('Links found:', links.map(l => l.url));

    return NextResponse.json({
      success: true,
      links: links,
      totalFound: links.length,
      metadata: {
        pageTitle,
        pageUrl: url,
        extractedAt: new Date().toISOString(),
        totalScriptsFound: scripts.length,
      }
    });

  } catch (error: any) {
    console.error('Extraction error:', error);

    let errorMessage = 'Failed to extract links';
    let statusCode = 500;

    if (error.code === 'ECONNABORTED') {
      errorMessage = 'Request timed out. The page took too long to respond.';
      statusCode = 408;
    } else if (error.response) {
      errorMessage = `Server responded with status ${error.response.status}`;
      statusCode = error.response.status;
    } else if (error.request) {
      errorMessage = 'No response received from the server. Check if the URL is accessible.';
    }

    return NextResponse.json(
      { 
        error: errorMessage,
        details: process.env.NODE_ENV === 'development' ? error.message : undefined,
        success: false,
        links: [],
        totalFound: 0,
      },
      { status: statusCode }
    );
  }
}

// Handle OPTIONS request for CORS
export async function OPTIONS() {
  return NextResponse.json({}, {
    headers: {
      'Allow': 'POST, OPTIONS',
    },
  });
}