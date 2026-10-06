import mongoose from "mongoose";


mongoose.connect(process.env.MONGO_URI);

mongoose.connection.on("connected", () => {
  console.log("Connected to MongoDB");
});


mongoose.connection.on("error", () => {
  console.log("Error connecting to MongoDB");
});

export default mongoose ;