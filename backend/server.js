const {app} = require('./src/app');
app.listen(process.env.SERVER_URL, () => {
    console.log(`Server running on SERVER_URL ${process.env.SERVER_URL}`);
});
