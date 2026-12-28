# CineVerse

A movie discovery website built with plain HTML, CSS and JavaScript. Browse popular and trending films, watch trailers, rate what you've seen, and get suggestions based on what you like.

There is no backend and nothing to install. Movie data comes from [TMDB](https://www.themoviedb.org/), and your ratings and lists are saved in your own browser.

## Features

- **Browse:** popular, trending this week and top-rated movies, with a featured film at the top of the page
- **Search:** results appear as you type
- **Movie details:** overview, genres, runtime, TMDB rating and top cast
- **Trailers:** opens the trailer on YouTube, or a YouTube search if TMDB doesn't list one
- **Ratings:** rate any movie from 1 to 5 stars
- **Watchlist and favorites:** save movies and find them in their own tabs
- **For You:** recommendations based on your ratings and favorites
- **Responsive layout:** adapts to desktop, tablet and phone screens

## Run it

1. Clone the repository:

   ```bash
   git clone https://github.com/AP24110010050/CINEVERSE.git
   cd CINEVERSE
   ```

2. Get a free API key from [TMDB](https://www.themoviedb.org/settings/api).

3. Open `script.js` and set your own key near the top of the file:

   ```js
   const TMDB_API_KEY = "YOUR_KEY";
   ```

4. Open `index.html` in your browser.

With `YOUR_KEY` left in place, the site shows a short list of demo movies instead of live data.

> Don't commit your real key to a public repository.

## How recommendations work

1. Movies you rate 4 or 5 stars, or mark as a favorite, become the starting points.
2. For each one, CineVerse asks TMDB for its recommended movies.
3. Every suggestion earns points from each starting movie that led to it. Favorites and 5-star ratings count for more than 4-star ratings.
4. Movies you've already rated or saved are removed, and the 18 highest-scoring ones are shown.

All of this runs in the browser.

## Project structure

| File | Purpose |
|---|---|
| `index.html` | Page layout, movie details window and navigation |
| `style.css` | Styling and responsive layout |
| `script.js` | TMDB requests, search, ratings, saved lists and recommendations |

## Limitations

- Ratings and lists stay in one browser. They don't sync between devices, and clearing site data deletes them.
- The API key sits in front-end code, so anyone using a hosted copy could see it. A public deployment should send requests through a small backend.

## Credits

Movie data and images come from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.
