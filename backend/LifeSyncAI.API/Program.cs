using System;
using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Serilog;
using LifeSyncAI.Core.Database;
using LifeSyncAI.Core.Contracts.Interfaces.Services;
using LifeSyncAI.Core.Services;
using LifeSyncAI.Core.Options;

namespace LifeSyncAI.API
{
    public class Program
    {
        public static async Task Main(string[] args)
        {
            // Enable legacy timestamp behavior for Npgsql to seamlessly handle DateTime without UTC cast issues
            AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

            // Configure Serilog from appsettings
            var basePath = Environment.GetEnvironmentVariable("ASPNETCORE_CONTENTROOT") ?? AppContext.BaseDirectory;
            var configuration = new ConfigurationBuilder()
                .SetBasePath(basePath)
                .AddJsonFile("appsettings.json")
                .Build();

            var options = new Serilog.Settings.Configuration.ConfigurationReaderOptions(
                typeof(Serilog.ConsoleLoggerConfigurationExtensions).Assembly,
                typeof(Serilog.FileLoggerConfigurationExtensions).Assembly
            );

            Log.Logger = new LoggerConfiguration()
                .ReadFrom.Configuration(configuration, options)
                .CreateLogger();

            try
            {
                Log.Information("Starting LifeSync AI Web API...");

                var builder = WebApplication.CreateBuilder(args);

                // Ensure binding to dynamic PORT supplied by Render or container environments
                var renderPort = Environment.GetEnvironmentVariable("PORT");
                if (!string.IsNullOrEmpty(renderPort))
                {
                    builder.WebHost.UseUrls($"http://0.0.0.0:{renderPort}");
                }

                // Use Serilog as the logging provider
                builder.Host.UseSerilog();

                // Add DbContext
                var rawConnectionString = builder.Configuration.GetConnectionString("DefaultConnection")
                    ?? throw new InvalidOperationException("Connection string 'DefaultConnection' not found.");

                builder.Services.AddDbContext<ApplicationDbContext>(options =>
                {
                    bool isPostgreSql = rawConnectionString.StartsWith("Host=", StringComparison.OrdinalIgnoreCase) ||
                                       (rawConnectionString.StartsWith("Server=", StringComparison.OrdinalIgnoreCase) && rawConnectionString.Contains(".neon.tech", StringComparison.OrdinalIgnoreCase)) ||
                                       rawConnectionString.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
                                       rawConnectionString.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase) ||
                                       (rawConnectionString.Contains("Port=", StringComparison.OrdinalIgnoreCase) && rawConnectionString.Contains("Username=", StringComparison.OrdinalIgnoreCase));

                    if (isPostgreSql)
                    {
                        string npgsqlConnectionString = NormalizePostgreSqlConnectionString(rawConnectionString);
                        options.UseNpgsql(npgsqlConnectionString, npgsqlOptions =>
                        {
                            npgsqlOptions.MigrationsAssembly("LifeSyncAI.Core");
                            npgsqlOptions.CommandTimeout(60);
                            npgsqlOptions.EnableRetryOnFailure(maxRetryCount: 3);
                        });
                    }
                    else if (rawConnectionString.Contains(".db") || rawConnectionString.Contains("DataSource") || rawConnectionString.Contains("Data Source"))
                    {
                        options.UseSqlite(rawConnectionString);
                    }
                    else
                    {
                        options.UseSqlServer(rawConnectionString, sqlOptions => sqlOptions.CommandTimeout(60));
                    }
                });

                // Add Controllers and SignalR
                builder.Services.AddControllers()
                    .AddApplicationPart(typeof(Program).Assembly);
                builder.Services.AddHttpContextAccessor();

                // Register Authentication & User services
                builder.Services.AddScoped<IAuthenticationService, AuthenticationService>();
                builder.Services.AddScoped<IUserService, UserService>();
                builder.Services.AddScoped<IEmailService, EmailService>();

                // Register Module Services
                builder.Services.AddScoped<IPlannerService, PlannerService>();
                builder.Services.AddScoped<IFinanceService, FinanceService>();
                builder.Services.AddScoped<IHealthService, HealthService>();
                builder.Services.AddScoped<IWorkoutService, WorkoutService>();
                builder.Services.AddScoped<ICareerService, CareerService>();
                builder.Services.AddScoped<IVaultService, VaultService>();
                builder.Services.AddScoped<IAiInsightsService, AiInsightsService>();
                builder.Services.AddScoped<IWellnessForecasterService, WellnessForecasterService>();
                builder.Services.AddScoped<IExternalSearchService, ExternalSearchService>();
                builder.Services.AddScoped<ICompanionService, CompanionService>();
                builder.Services.AddScoped<ILifeScoreService, LifeScoreService>();

                // Configure Supabase Storage
                builder.Services.Configure<SupabaseOptions>(
                    builder.Configuration.GetSection(SupabaseOptions.SectionName));
                builder.Services.AddHttpClient<ISupabaseStorageService, SupabaseStorageService>();
                builder.Services.AddHttpClient<ProfileImageMigrationService>();

                // Validate Supabase settings on startup in production
                var supabaseSection = builder.Configuration.GetSection(SupabaseOptions.SectionName);
                var supabaseOptions = supabaseSection.Get<SupabaseOptions>() ?? new SupabaseOptions();
                if (!builder.Environment.IsDevelopment() && !supabaseOptions.IsConfigured)
                {
                    throw new InvalidOperationException("Production Supabase Storage configuration is missing required settings ('Supabase:Url', 'Supabase:ServiceRoleKey', or 'Supabase:AvatarBucket').");
                }

                // Register Reports Asynchronous Background Processing Services
                builder.Services.AddSingleton<LifeSyncAI.Core.Services.IReportQueue, LifeSyncAI.Core.Services.ReportQueue>();
                builder.Services.AddSingleton<LifeSyncAI.Core.Services.IReportRepository, LifeSyncAI.Core.Services.ReportRepository>();
                builder.Services.AddHostedService<LifeSyncAI.Core.Services.ReportProcessorService>();
                builder.Services.AddHostedService<LifeSyncAI.Core.Services.PlannerAutomationHostedService>();
                builder.Services.AddHostedService<LifeSyncAI.Core.Services.DatabaseKeepAliveHostedService>();

                // Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
                builder.Services.AddEndpointsApiExplorer();
                builder.Services.AddSwaggerGen(c =>
                {
                    c.SwaggerDoc("v1", new OpenApiInfo 
                    { 
                        Title = "LifeSync AI API", 
                        Version = "v1",
                        Description = "Production-Level API for Personal Intelligence Platform"
                    });

                    // Add JWT Authentication option in Swagger UI
                    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
                    {
                        Description = "JWT Authorization header using the Bearer scheme. Example: \"Bearer {token}\"",
                        Name = "Authorization",
                        In = ParameterLocation.Header,
                        Type = SecuritySchemeType.ApiKey,
                        Scheme = "Bearer"
                    });

                    c.AddSecurityRequirement(new OpenApiSecurityRequirement
                    {
                        {
                            new OpenApiSecurityScheme
                            {
                                Reference = new OpenApiReference
                                {
                                    Type = ReferenceType.SecurityScheme,
                                    Id = "Bearer"
                                }
                            },
                            Array.Empty<string>()
                        }
                    });
                });

                // Configure JWT Authentication
                var jwtSettings = builder.Configuration.GetSection("JwtSettings");
                var secretKey = jwtSettings["Secret"];
                if (string.IsNullOrEmpty(secretKey) || secretKey == "TemporaryFallbackSecretKeyMakeSureItIsLongEnough")
                {
                    if (!builder.Environment.IsDevelopment())
                    {
                        throw new InvalidOperationException("Production JWT Secret key is not configured or uses insecure defaults.");
                    }
                    secretKey = "TemporaryFallbackSecretKeyMakeSureItIsLongEnough";
                }
                var key = Encoding.ASCII.GetBytes(secretKey);

                builder.Services.AddAuthentication(options =>
                {
                    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
                    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
                })
                .AddJwtBearer(options =>
                {
                    options.RequireHttpsMetadata = !builder.Environment.IsDevelopment(); // Enforced HTTPS metadata in production
                    options.SaveToken = true;
                    options.TokenValidationParameters = new TokenValidationParameters
                    {
                        ValidateIssuerSigningKey = true,
                        IssuerSigningKey = new SymmetricSecurityKey(key),
                        ValidateIssuer = true,
                        ValidIssuer = jwtSettings["Issuer"],
                        ValidateAudience = true,
                        ValidAudience = jwtSettings["Audience"],
                        ValidateLifetime = true,
                        ClockSkew = TimeSpan.Zero // Remove delay of token expiry
                    };

                    // Wire SignalR and HttpOnly Cookie Token Authorization
                    options.Events = new JwtBearerEvents
                    {
                        OnMessageReceived = context =>
                        {
                            // 1. Try to read token from authorization header first
                            string? authHeader = context.Request.Headers["Authorization"];
                            if (string.IsNullOrEmpty(authHeader))
                            {
                                // 2. If not present in headers, try reading from the HttpOnly cookie
                                if (context.Request.Cookies.TryGetValue("accessToken", out var cookieToken))
                                {
                                    context.Token = cookieToken;
                                }
                            }

                            // 3. Fallback to query string for SignalR hubs
                            var accessToken = context.Request.Query["access_token"];
                            var path = context.HttpContext.Request.Path;
                            if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
                            {
                                context.Token = accessToken;
                            }
                            return Task.CompletedTask;
                        }
                    };
                });

                // Configure reverse proxy forwarded headers for Render / Cloud container hosting
                builder.Services.Configure<ForwardedHeadersOptions>(options =>
                {
                    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
                    options.KnownIPNetworks.Clear();
                    options.KnownProxies.Clear();
                });

                // CORS Policy setup - Allow ANY frontend origin dynamically with credentialed cookie/token support
                builder.Services.AddCors(options =>
                {
                    options.AddPolicy("CorsPolicy", policy =>
                    {
                        policy.SetIsOriginAllowed(origin => true) // Evaluates to true for ANY frontend origin
                              .AllowAnyMethod()
                              .AllowAnyHeader()
                              .AllowCredentials()
                              .WithExposedHeaders("X-Demo-OTP", "Content-Disposition")
                              .SetPreflightMaxAge(TimeSpan.FromMinutes(30));
                    });
                });

                var app = builder.Build();

                // 1. Process reverse proxy forwarded headers FIRST so Kestrel correctly reads HTTPS scheme from Render proxy
                app.UseForwardedHeaders();

                // 2. CORS must execute BEFORE HttpsRedirection, Routing, and Authentication
                // so that preflight OPTIONS requests are handled immediately with 204 No Content and appropriate CORS headers
                app.UseCors("CorsPolicy");

                // 3. Global Exception Handler: Guarantees standardized JSON response and preserves CORS headers on unhandled errors
                app.UseExceptionHandler(errorApp =>
                {
                    errorApp.Run(async httpContext =>
                    {
                        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;
                        httpContext.Response.ContentType = "application/json";

                        var exceptionHandlerPathFeature = httpContext.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerPathFeature>();
                        if (exceptionHandlerPathFeature?.Error != null)
                        {
                            Log.Error(exceptionHandlerPathFeature.Error, "Unhandled API Exception on path {Path}", httpContext.Request.Path);
                        }

                        var errorResponse = LifeSyncAI.Core.Responses.ApiResponse<string>.Fail("An unexpected server error occurred. Please try again later.");
                        await httpContext.Response.WriteAsJsonAsync(errorResponse);
                    });
                });

                // Auto-Migrate and Seed Database at Startup
                using (var scope = app.Services.CreateScope())
                {
                    var services = scope.ServiceProvider;
                    try
                    {
                        var context = services.GetRequiredService<ApplicationDbContext>();
                        await DatabaseSeeder.SeedAsync(context);
                        Log.Information("Database migration and seeding completed successfully.");
                    }
                    catch (Exception ex)
                    {
                        Log.Error(ex, "An error occurred while migrating or seeding the database.");
                    }
                }

                // Configure the HTTP request pipeline.
                if (app.Environment.IsDevelopment())
                {
                    app.UseSwagger();
                    app.UseSwaggerUI();

                    try
                    {
                        var url = "http://localhost:5048/swagger";
                        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo
                        {
                            FileName = url,
                            UseShellExecute = true
                        });
                    }
                    catch (Exception ex)
                    {
                        Log.Warning($"Could not automatically launch browser: {ex.Message}");
                    }
                }

                if (!app.Environment.IsDevelopment())
                {
                    app.UseHttpsRedirection();
                }

                app.UseAuthentication();
                app.UseAuthorization();

                // Unauthenticated Health & Ping probes for UptimeRobot, Render, and Frontend Warm-Up
                // Supports both GET and HEAD methods so monitors and warm-up requests succeed with 200 OK
                // Zero database access, zero authentication, and no sensitive infrastructure details
                var healthProbe = (Microsoft.AspNetCore.Http.HttpContext httpContext) =>
                {
                    try
                    {
                        httpContext.Response.Headers.CacheControl = "no-store, no-cache, must-revalidate";
                        httpContext.Response.Headers.Pragma = "no-cache";

                        return Results.Ok(new
                        {
                            status = "Healthy",
                            service = "LifeSync AI API",
                            timestampUtc = DateTime.UtcNow,
                            timestampIst = DateTime.UtcNow.AddMinutes(330).ToString("yyyy-MM-dd HH:mm:ss 'IST'")
                        });
                    }
                    catch (Exception ex)
                    {
                        Log.Warning(ex, "Health probe check encountered an unexpected error.");
                        return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
                    }
                };

                string[] probeMethods = ["GET", "HEAD"];
                app.MapMethods("/", probeMethods, healthProbe).AllowAnonymous();
                app.MapMethods("/health", probeMethods, healthProbe).AllowAnonymous();
                app.MapMethods("/ping", probeMethods, healthProbe).AllowAnonymous();
                app.MapMethods("/api/ping", probeMethods, healthProbe).AllowAnonymous();
                app.MapMethods("/api/health", probeMethods, healthProbe).AllowAnonymous();

                app.MapControllers();
                
                // Map hubs for SignalR (to be defined later)
                // app.MapHub<NotificationHub>("/hubs/notifications");

                // CLI Command: Safe, idempotent migration of legacy profile photos to Supabase Storage
                if (args.Length > 0 && Array.Exists(args, a => a.Equals("--migrate-avatars", StringComparison.OrdinalIgnoreCase)))
                {
                    bool dryRun = Array.Exists(args, a => a.Equals("--dry-run", StringComparison.OrdinalIgnoreCase));
                    Log.Information("Executing avatar migration CLI command. DryRun={DryRun}", dryRun);
                    using var scope = app.Services.CreateScope();
                    var migrationService = scope.ServiceProvider.GetRequiredService<ProfileImageMigrationService>();
                    var report = await migrationService.MigrateAllAsync(dryRun);
                    foreach (var log in report.Logs)
                    {
                        Console.WriteLine(log);
                    }
                    return;
                }

                app.Run();
            }
            catch (Exception ex)
            {
                Log.Fatal(ex, "LifeSync AI Web API terminated unexpectedly during startup.");
            }
            finally
            {
                Log.CloseAndFlush();
            }
        }

        /// <summary>
        /// Normalizes PostgreSQL connection string formats (URI and ADO.NET) for reliable Npgsql connectivity.
        /// </summary>
        private static string NormalizePostgreSqlConnectionString(string raw)
        {
            if (raw.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
                raw.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    var uri = new Uri(raw);
                    var userInfo = uri.UserInfo.Split(':');
                    var username = userInfo.Length > 0 ? Uri.UnescapeDataString(userInfo[0]) : "";
                    var password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : "";
                    var host = uri.Host;
                    var port = uri.Port > 0 ? uri.Port : 5432;
                    var database = uri.AbsolutePath.TrimStart('/');

                    var builder = new StringBuilder();
                    builder.Append($"Host={host};Port={port};Database={database};Username={username};Password={password};");
                    builder.Append("SSL Mode=Require;Trust Server Certificate=true;");
                    return builder.ToString();
                }
                catch (Exception ex)
                {
                    Log.Warning($"Failed to parse PostgreSQL URI, using raw connection string: {ex.Message}");
                }
            }

            // If it's a Neon host and does not explicitly specify SSL Mode, ensure SSL Mode=Require
            if (raw.Contains(".neon.tech", StringComparison.OrdinalIgnoreCase) && !raw.Contains("SSL Mode", StringComparison.OrdinalIgnoreCase))
            {
                if (!raw.EndsWith(";")) raw += ";";
                raw += "SSL Mode=Require;Trust Server Certificate=true;";
            }

            return raw;
        }
    }
}
