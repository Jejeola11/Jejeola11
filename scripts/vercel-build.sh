#!/usr/bin/env bash
set -euo pipefail
# Assemble verified mobile-optimized showcase MP4s as ordinary static assets.
mkdir -p influencer/media/showcase-web
cat influencer/media/showcase-web-parts/1000451579/part-* > influencer/media/showcase-web/1000451579.mp4
echo '14bb41cf17ce1c0b054de6fa055e9ddf18f53d6a6ea156761ad1f53743a3ba4d  influencer/media/showcase-web/1000451579.mp4' | sha256sum -c -
cat influencer/media/showcase-web-parts/1000449432/part-* > influencer/media/showcase-web/1000449432.mp4
echo '05a8f394b98a39aa12ebc840b3197923cd7cbc2447f6986b7e1b78eafecfeba8  influencer/media/showcase-web/1000449432.mp4' | sha256sum -c -
cat influencer/media/showcase-web-parts/1000464961/part-* > influencer/media/showcase-web/1000464961.mp4
echo 'c36502e50c7e16f1dbaf2910a480f5119d1c3596ed04859c316df085560cd200  influencer/media/showcase-web/1000464961.mp4' | sha256sum -c -
cat influencer/media/showcase-web-parts/1000457634/part-* > influencer/media/showcase-web/1000457634.mp4
echo '85f574d5b752e6bc4a21dd18beb1732d94cca764291ae2956028d5502ceb6c5b  influencer/media/showcase-web/1000457634.mp4' | sha256sum -c -
cat influencer/media/showcase-web-parts/1000451364/part-* > influencer/media/showcase-web/1000451364.mp4
echo '69539955d97aa4a7d24144b193d782187b99629d90d91335d77cf257b7c409f7  influencer/media/showcase-web/1000451364.mp4' | sha256sum -c -
cat influencer/media/showcase-web-parts/1000459892/part-* > influencer/media/showcase-web/1000459892.mp4
echo '35bd53731ebf6decfb3f291a9f2b88845ac92031f44b5cd46f991c4654c84151  influencer/media/showcase-web/1000459892.mp4' | sha256sum -c -
cat influencer/media/showcase-web-parts/1000468021/part-* > influencer/media/showcase-web/1000468021.mp4
echo '216a7e63655f170f2e5043e80791765462b928347a7cd6f4b40ef95ce2142aca  influencer/media/showcase-web/1000468021.mp4' | sha256sum -c -
cat influencer/media/showcase-web-parts/1000457697/part-* > influencer/media/showcase-web/1000457697.mp4
echo '6f940ab64d03047cb070cab38d4725e27793f44a560cb223c63f4f3796efeed0  influencer/media/showcase-web/1000457697.mp4' | sha256sum -c -
cat influencer/media/showcase-web-parts/1000444359/part-* > influencer/media/showcase-web/1000444359.mp4
echo 'fa936afb0d11503d2507973f4f1963ef8cb9de0c25262f6c89130998d5b0abcd  influencer/media/showcase-web/1000444359.mp4' | sha256sum -c -
rm -rf influencer/media/showcase-web-parts
node scripts/install-meta-pixel.cjs
node --test tests/credit-policy.test.cjs && cd atelier-v2/media/academy && f=course-intro-upload-1763.mp4 && cat course-upload-part[0-9][0-9] > $f && echo "e2c9f9a9d1ef3c50569319719ce3ea2937fba18f1348347502c6e315c33caa56  $f" | sha256sum -c - && rm course-upload-part* course-original.part*
