const axios = require('axios');

const SHORTENER_URL = 'http://localhost:3000';
const REDIRECT_URL = 'http://localhost:3001';
const ANALYTICS_URL = 'http://localhost:3002';

// Test URLs
const testUrls = [
  'https://www.example.com/very/long/path/to/article',
  'https://github.com/facebook/react/blob/main/README.md',
  'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
  'https://nodejs.org/en/docs/guides/nodejs-docker-webapp/',
  'https://aws.amazon.com/blogs/aws/aws-lambda-serverless-computing/',
];

let shortCodes = [];

/**
 * Phase 1: Create short URLs
 */
async function createShortUrls() {
  console.log('\n📝 Phase 1: Creating short URLs...\n');

  for (const url of testUrls) {
    try {
      const response = await axios.post(`${SHORTENER_URL}/shorten`, {
        longUrl: url,
      });

      shortCodes.push(response.data.shortCode);
      console.log(`✓ Created: ${response.data.shortCode} → ${url.substring(0, 50)}...`);
    } catch (error) {
      console.error(`✗ Failed: ${error.message}`);
    }
  }

  console.log(`\nTotal short codes created: ${shortCodes.length}`);
}

/**
 * Phase 2: Simulate traffic to redirect service
 * This demonstrates why Redirect Service needs independent scaling
 */
async function simulateRedirectTraffic() {
  console.log('\n🚀 Phase 2: Simulating 100 redirects (heavy traffic)...\n');

  const promises = [];
  for (let i = 0; i < 100; i++) {
    const randomCode = shortCodes[Math.floor(Math.random() * shortCodes.length)];
    if (randomCode) {
      promises.push(
        axios
          .get(`${REDIRECT_URL}/${randomCode}`, {
            maxRedirects: 0,
            validateStatus: () => true, // Accept all status codes
          })
          .catch(() => null)
      );
    }
  }

  const results = await Promise.all(promises);
  const successful = results.filter((r) => r && r.status === 301).length;

  console.log(`✓ Successful redirects: ${successful}/100`);
  console.log(`✓ Cache hit rate will improve with repeated traffic`);
}

/**
 * Phase 3: Check analytics
 */
async function checkAnalytics() {
  console.log('\n📊 Phase 3: Checking analytics...\n');

  try {
    // Top links
    const topResponse = await axios.get(`${ANALYTICS_URL}/analytics/top?limit=5`);
    console.log('Top 5 Most Clicked Links:');
    topResponse.data.topLinks.forEach((link, idx) => {
      console.log(`  ${idx + 1}. ${link.shortCode}: ${link.clicks} clicks`);
    });

    // Hourly stats
    const hourlyResponse = await axios.get(`${ANALYTICS_URL}/analytics/hourly`);
    console.log(`\nTotal clicks (all-time): ${hourlyResponse.data.totalClicks}`);

    // Detailed analytics for first short code
    if (shortCodes.length > 0) {
      const detailResponse = await axios.get(
        `${ANALYTICS_URL}/analytics/${shortCodes[0]}?detailed=true`
      );
      console.log(`\nDetailed stats for ${shortCodes[0]}:`);
      console.log(`  Total clicks: ${detailResponse.data.totalClicks}`);
      if (detailResponse.data.userAgentBreakdown) {
        console.log(`  User agent breakdown:`, detailResponse.data.userAgentBreakdown);
      }
    }
  } catch (error) {
    console.error(`✗ Analytics error: ${error.message}`);
  }
}

/**
 * Phase 4: Service metrics
 */
async function checkServiceMetrics() {
  console.log('\n⚙️  Phase 4: Service Metrics\n');

  try {
    const shortenerStats = await axios.get(`${SHORTENER_URL}/stats`);
    const redirectStats = await axios.get(`${REDIRECT_URL}/stats`);
    const analyticsStats = await axios.get(`${ANALYTICS_URL}/stats`);

    console.log('📌 Shortener Service:');
    console.log(`   Requests: ${shortenerStats.data.metrics.shortenRequests}`);
    console.log(`   Successful: ${shortenerStats.data.metrics.successfulShortens}`);
    console.log(`   Total URLs: ${shortenerStats.data.totalUrls}`);

    console.log('\n🔄 Redirect Service (Heavy Traffic):');
    console.log(`   Requests: ${redirectStats.data.metrics.redirectRequests}`);
    console.log(`   Successful: ${redirectStats.data.metrics.successfulRedirects}`);
    console.log(`   Success Rate: ${redirectStats.data.metrics.successRate}`);
    console.log(`   Cache Hit Rate: ${redirectStats.data.metrics.cacheHitRate}`);
    console.log(`   Avg Response Time: ${redirectStats.data.metrics.avgResponseTime.toFixed(2)}ms`);
    console.log(`   Cache Size: ${redirectStats.data.cache.size}`);

    console.log('\n📈 Analytics Service:');
    console.log(`   Track Requests: ${analyticsStats.data.metrics.trackRequests}`);
    console.log(`   Unique Codes Tracked: ${analyticsStats.data.metrics.uniqueCodesTracked}`);
    console.log(`   Total Data Clicks: ${analyticsStats.data.data.totalClicks}`);

    console.log('\n💡 Key Insight:');
    console.log('   The Redirect Service receives 100x+ more traffic than Shortener.');
    console.log('   In production, you would scale Redirect Service independently!');
    console.log('   Example: 1 Shortener, 10 Redirect, 2 Analytics instances.');
  } catch (error) {
    console.error(`✗ Metrics error: ${error.message}`);
  }
}

/**
 * Run all tests
 */
async function runAllTests() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('   URL SHORTENER WITH ANALYTICS - LOAD TEST');
  console.log('═══════════════════════════════════════════════════════════');

  try {
    await createShortUrls();
    await simulateRedirectTraffic();
    await checkAnalytics();
    await checkServiceMetrics();

    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('   ✓ Load test complete!');
    console.log('═══════════════════════════════════════════════════════════\n');
  } catch (error) {
    console.error('Test failed:', error.message);
    console.log('\nMake sure all three services are running:');
    console.log('  npm run shortener');
    console.log('  npm run redirect');
    console.log('  npm run analytics');
  }
}

runAllTests();
