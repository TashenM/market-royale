# Notes for the next update

Collected after 1.3.1. Both items are built and tested on `next`, ready as 1.3.2 when the go-ahead is given.

## Blurry white pill at the top of the screen (19 Dec, fixed on `next`)

The pop-up message ("Order placed", "Your stop-loss sold…") is created the first time one shows and then stays on
the page. When hidden it was only moved up by its own height, which on iPhones with a notch or Dynamic Island
(about 59px of status bar) left it sitting under the status bar: a white pill with a soft shadow, there for the
rest of the session. Hidden messages now move fully off screen past the status bar and are invisible; showing one
still lands just below the status bar. Reproduced and checked with a simulated iPhone top area.

## Insights news: show the website, not "Fiscal.ai" (19 Dec, built on `next`)

Alpaca's news feed now labels every article with the service that gathers them ("Fiscal.ai") instead of who
published it, so every headline in "In the news" says "Fiscal.ai". Show the website the article is on instead,
taken from its link: "marketscreener.com", "businesswire.com" and so on (without "www."). Keep the time as when the
article was published ("5h ago").

Checked on MU (19 Dec): volume, trend, past year, bumpiness, earnings, analysts and key numbers all came back and
add up (Friday 52.9M shares vs a usual 33.5M, 1.58× "Busy", the day after record results). Finnhub's free plan
returns analyst ratings and key numbers.
